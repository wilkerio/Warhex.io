package network

import (
	"context"
	"encoding/json"
	"log"
	"server/game"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Daily streak, counted by the server. A logged-in player earns the day by being active in a match
// for dailyGoalSeconds; milestones of the streak unlock cosmetic packs (textures for the player's
// units and buildings, shown to everybody). The client never reports time, so it can't be faked.
// State lives in public.daily_streak; without a Postgres DSN it lasts until the server restarts.

const (
	dailyGoalSeconds  = 30 * 60
	dailyIdleCutoff   = 30 * time.Second // no input for this long = away, the clock stops
	dailySaveInterval = 30 * time.Second
	dailyPushEvery    = 10 // seconds between progress updates sent to the player
)

// Same order as PACKS in client/src/components/DailyRewards.js (the index goes over the wire).
var dailyPacks = []struct {
	Day  int
	Slug string
}{
	{1, "natureza"}, {2, "camuflagem"}, {3, "deserto"}, {5, "oceano"}, {7, "neon"},
	{10, "aco"}, {14, "gelo"}, {18, "cobre"}, {21, "chamas"}, {25, "sakura"},
	{30, "dourado"}, {35, "egito"}, {40, "lava"}, {45, "tempestade"}, {50, "toxico"},
	{60, "vazio"}, {70, "aurora"}, {80, "retro"}, {90, "galaxia"}, {100, "holografico"},
}

type dailyState struct {
	Streak   int      `json:"streak"`
	Best     int      `json:"best"`
	Last     string   `json:"last"` // last day the goal was met
	Day      string   `json:"day"`  // day that Secs belongs to
	Secs     int      `json:"secs"`
	Packs    []string `json:"packs"`
	Equipped string   `json:"equipped"`
	Fx       string   `json:"fx"`   // equipped bullet effect
	Bush     string   `json:"bush"` // equipped bush colour

	dirty    bool
	lastSave time.Time
	pushed   int
}

var (
	dailyMu         sync.Mutex
	dailyStates     = map[string]*dailyState{}
	dailyPackOf     = map[game.ID]byte{} // player id -> equipped pack index (1-based), shown to everybody
	dailyTickerOnce sync.Once
	dailySchemaOnce sync.Once
	dailyZone       = time.FixedZone("BRT", -3*60*60) // the day changes at midnight in Brasilia
)

func dailyDayKey(t time.Time) string { return t.In(dailyZone).Format("2006-01-02") }

func dailyDaysBetween(a, b string) int {
	ta, errA := time.ParseInLocation("2006-01-02", a, dailyZone)
	tb, errB := time.ParseInLocation("2006-01-02", b, dailyZone)
	if errA != nil || errB != nil {
		return 99
	}
	return int(tb.Sub(ta).Hours()/24 + 0.5)
}

func dailyPackIndex(slug string) byte {
	for i, p := range dailyPacks {
		if p.Slug == slug {
			return byte(i + 1)
		}
	}
	return 0
}

func dailyOwns(st *dailyState, slug string) bool {
	for _, p := range st.Packs {
		if p == slug {
			return true
		}
	}
	return false
}

func dailyEnsureSchema() {
	dailySchemaOnce.Do(func() {
		db := bossProgressDB()
		if db == nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		_, _ = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS public.daily_streak (
			progress_user_id text PRIMARY KEY,
			state jsonb NOT NULL DEFAULT '{}'::jsonb,
			updated_at timestamptz NOT NULL DEFAULT now())`)
		_, _ = db.ExecContext(ctx, `ALTER TABLE public.daily_streak ENABLE ROW LEVEL SECURITY`)
	})
}

func dailyLoadFromDB(userID string) *dailyState {
	st := &dailyState{Packs: []string{}}
	db := bossProgressDB()
	if db == nil {
		return st
	}
	dailyEnsureSchema()
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	var raw []byte
	err := db.QueryRowContext(ctx, `SELECT state FROM public.daily_streak WHERE progress_user_id = $1`, userID).Scan(&raw)
	if err == nil && len(raw) > 0 {
		_ = json.Unmarshal(raw, st)
	}
	if st.Packs == nil {
		st.Packs = []string{}
	}
	return st
}

func dailySave(userID string, st dailyState) {
	db := bossProgressDB()
	if db == nil {
		return
	}
	raw, err := json.Marshal(st)
	if err != nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	if _, err := db.ExecContext(ctx, `INSERT INTO public.daily_streak (progress_user_id, state, updated_at)
		VALUES ($1, $2::jsonb, now())
		ON CONFLICT (progress_user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`, userID, string(raw)); err != nil {
		log.Printf("daily streak: save failed: %v", err)
	}
}

// dailyRollover starts a fresh counter on a new day. Caller holds dailyMu.
func dailyRollover(st *dailyState, today string) {
	if st.Day != today {
		st.Day = today
		st.Secs = 0
		st.dirty = true
	}
}

// dailyView is what the player sees: the streak is broken when a whole day was skipped.
func dailyView(st *dailyState, today string) map[string]interface{} {
	streak := st.Streak
	if st.Last == "" || dailyDaysBetween(st.Last, today) > 1 {
		streak = 0
	}
	return map[string]interface{}{
		"streak":   streak,
		"best":     st.Best,
		"done":     st.Last == today,
		"secs":     st.Secs,
		"goal":     dailyGoalSeconds,
		"packs":    st.Packs,
		"equipped": st.Equipped,
		"fx":       st.Fx,
		"bush":     st.Bush,
	}
}

func dailySendState(conn *websocket.Conn, view map[string]interface{}, fresh []string) {
	if conn == nil {
		return
	}
	if fresh != nil {
		view["fresh"] = fresh
	}
	body, err := json.Marshal(view)
	if err != nil {
		return
	}
	sendToClient(conn, EncodeMessage(Message{Type: MessageTypeDailyState, Payload: body}), nil)
}

func encodeDailyPack(playerID game.ID, idx byte) []byte {
	return EncodeMessage(Message{Type: MessageTypePlayerPack, Payload: []byte{byte(playerID), idx}})
}

func dailySetPackOf(player *game.Player, idx byte) {
	dailyMu.Lock()
	if idx == 0 {
		delete(dailyPackOf, player.ID)
	} else {
		dailyPackOf[player.ID] = idx
	}
	dailyMu.Unlock()
	broadcastToAll(encodeDailyPack(player.ID, idx))
}

// sendAllPacks tells a joining player which pack every player in the match wears.
func sendAllPacks(joiner *game.Player) {
	if joiner == nil || joiner.Conn == nil {
		return
	}
	dailyMu.Lock()
	msgs := make([][]byte, 0, len(dailyPackOf))
	for id, idx := range dailyPackOf {
		msgs = append(msgs, encodeDailyPack(id, idx))
	}
	dailyMu.Unlock()
	for _, m := range msgs {
		sendToClient(joiner.Conn, m, nil)
	}
}

// applyDailyAsync loads the account's streak when it joins and starts the shared clock.
func applyDailyAsync(player *game.Player, userID string) {
	if player == nil || userID == "" {
		return
	}
	dailyTickerOnce.Do(func() { go dailyTickLoop() })
	go func() {
		dailyMu.Lock()
		st := dailyStates[userID]
		dailyMu.Unlock()
		if st == nil {
			loaded := dailyLoadFromDB(userID)
			dailyMu.Lock()
			if dailyStates[userID] == nil {
				dailyStates[userID] = loaded
			}
			st = dailyStates[userID]
			dailyMu.Unlock()
		}
		today := dailyDayKey(time.Now())
		dailyMu.Lock()
		dailyRollover(st, today)
		view := dailyView(st, today)
		idx := dailyPackIndex(st.Equipped)
		fxIdx := dailyFxIndex(st.Fx)
		dailyMu.Unlock()
		dailySendState(player.Conn, view, nil)
		if idx != 0 {
			dailySetPackOf(player, idx)
		}
		if fxIdx != 0 {
			dailySetFxOf(player, fxIdx)
		}
	}()
}

type dailyTickAction struct {
	conn  *websocket.Conn
	view  map[string]interface{}
	fresh []string
	perks []string
	save  *dailyState
	user  string
	pack  *game.Player
	idx   byte
}

func dailyTickLoop() {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for range ticker.C {
		dailyTick()
	}
}

func dailyTick() {
	game.State.RLock()
	players := make([]*game.Player, 0, len(game.State.Players))
	for _, p := range game.State.Players {
		if p != nil && !p.IsBot && !p.IsBoss && p.AuthUserID != "" && p.Conn != nil && !p.IsMarkedForRemoval() {
			players = append(players, p)
		}
	}
	game.State.RUnlock()
	if len(players) == 0 {
		return
	}

	now := time.Now()
	today := dailyDayKey(now)
	counted := map[string]bool{}
	var actions []dailyTickAction

	dailyMu.Lock()
	for _, p := range players {
		st := dailyStates[p.AuthUserID]
		if st == nil || counted[p.AuthUserID] {
			continue
		}
		counted[p.AuthUserID] = true
		dailyRollover(st, today)
		if st.Last == today || now.Sub(p.GetLastActivity()) > dailyIdleCutoff {
			continue
		}
		st.Secs++
		st.dirty = true
		act := dailyTickAction{conn: p.Conn, user: p.AuthUserID}

		if st.Secs >= dailyGoalSeconds {
			if st.Last != "" && dailyDaysBetween(st.Last, today) == 1 {
				st.Streak++
			} else {
				st.Streak = 1
			}
			oldBest := st.Best
			if st.Streak > st.Best {
				st.Best = st.Streak
			}
			act.perks = dailyFreshPerks(oldBest, st.Best)
			st.Last = today
			st.Secs = dailyGoalSeconds
			act.fresh = []string{} // non-nil marks "goal just met" for the client
			for _, pk := range dailyPacks {
				if pk.Day <= st.Streak && !dailyOwns(st, pk.Slug) {
					st.Packs = append(st.Packs, pk.Slug)
					act.fresh = append(act.fresh, pk.Slug)
				}
			}
			if st.Equipped == "" && len(act.fresh) > 0 {
				st.Equipped = act.fresh[len(act.fresh)-1]
				act.pack = p
				act.idx = dailyPackIndex(st.Equipped)
			}
			cp := *st
			act.save = &cp
			st.dirty = false
			st.lastSave = now
			act.view = dailyView(st, today)
			act.view["freshPerks"] = act.perks
		} else {
			st.pushed++
			if st.pushed >= dailyPushEvery {
				st.pushed = 0
				act.view = dailyView(st, today)
			}
			if st.dirty && now.Sub(st.lastSave) >= dailySaveInterval {
				cp := *st
				act.save = &cp
				st.dirty = false
				st.lastSave = now
			}
		}
		actions = append(actions, act)
	}
	dailyMu.Unlock()

	for _, a := range actions {
		if a.save != nil {
			go dailySave(a.user, *a.save)
		}
		if a.view != nil {
			dailySendState(a.conn, a.view, a.fresh)
		}
		if a.pack != nil {
			dailySetPackOf(a.pack, a.idx)
		}
	}
}

// handleClientDailyEquip: the player picks one of the packs they own (or "" for the default look).
func handleClientDailyEquip(conn *websocket.Conn, payload []byte) {
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player == nil || player.AuthUserID == "" {
		return
	}
	var req struct {
		P string `json:"p"`
	}
	if err := json.Unmarshal(payload, &req); err != nil {
		return
	}
	today := dailyDayKey(time.Now())
	dailyMu.Lock()
	st := dailyStates[player.AuthUserID]
	owner := game.IsOwnerUserID(player.AuthUserID)
	if st == nil || (req.P != "" && !dailyOwns(st, req.P) && !(owner && dailyPackIndex(req.P) != 0)) {
		dailyMu.Unlock()
		log.Printf("daily equip: refused pack=%q owner=%v state=%v", req.P, owner, st != nil)
		return
	}
	log.Printf("daily equip: pack=%q owner=%v", req.P, owner)
	st.Equipped = req.P
	cp := *st
	st.lastSave = time.Now()
	st.dirty = false
	view := dailyView(st, today)
	idx := dailyPackIndex(st.Equipped)
	dailyMu.Unlock()

	go dailySave(player.AuthUserID, cp)
	dailySendState(conn, view, nil)
	dailySetPackOf(player, idx)
}

// dailyOnPlayerLeft forgets the pack a player wore (called when the match removes them).
func dailyOnPlayerLeft(id game.ID) {
	dailyMu.Lock()
	delete(dailyPackOf, id)
	delete(dailyFxOf, id)
	dailyMu.Unlock()
}
