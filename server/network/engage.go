package network

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"hash/fnv"
	"log"
	"server/game"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Engagement layer: daily challenges, weekly ranking, weekend double points and friend invites.
// Everything is computed here from the match result the server itself measured, so the client
// can only display it. Points feed the weekly ranking and, when one is open, the season.

const (
	challengeBonusPts  = 50  // per challenge completed
	weekendMultiplier  = 2   // Saturday and Sunday (BRT)
	weeklyTopSize      = 10
	inviterRewardPts   = 200 // inviter, per friend who played a real first match
	inviteeRewardPts   = 100 // the invited friend
	inviteMinMinutes   = 5   // first match must last this long to count
	inviteMaxPerWeek   = 5   // rewarded friends per inviter per week
	inviteCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
)

var (
	engageSchemaOnce sync.Once
	engageZone       = time.FixedZone("BRT", -3*60*60)
)

type challengeDef struct {
	Type   string // kills | time | score
	Target int
}

func engageDayKey(t time.Time) string { return t.In(engageZone).Format("2006-01-02") }

// Monday of the week (BRT) identifies the weekly ranking.
func engageWeekKey(t time.Time) string {
	l := t.In(engageZone)
	back := (int(l.Weekday()) + 6) % 7
	return l.AddDate(0, 0, -back).Format("2006-01-02")
}

func engageIsWeekend(t time.Time) bool {
	d := t.In(engageZone).Weekday()
	return d == time.Saturday || d == time.Sunday
}

func engageMultiplier(t time.Time) int {
	if engageIsWeekend(t) {
		return weekendMultiplier
	}
	return 1
}

// Three challenges per day (one of each kind), targets picked by the date so every player gets the same.
func engageChallenges(day string) []challengeDef {
	h := fnv.New32a()
	h.Write([]byte(day))
	seed := h.Sum32()
	if seed == 0 {
		seed = 1
	}
	next := func(n int) int {
		seed = seed*1664525 + 1013904223
		return int((uint64(seed) * uint64(n)) >> 32)
	}
	kills := []int{3, 5, 8}
	mins := []int{5, 10, 15}
	score := []int{3000, 6000, 10000}
	return []challengeDef{
		{"kills", kills[next(len(kills))]},
		{"time", mins[next(len(mins))]},
		{"score", score[next(len(score))]},
	}
}

func engageEnsureSchema() {
	engageSchemaOnce.Do(func() {
		db := bossProgressDB()
		if db == nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		stmts := []string{
			`CREATE TABLE IF NOT EXISTS public.weekly_points (
				week_id text NOT NULL, progress_user_id text NOT NULL, display_name text NOT NULL DEFAULT '',
				points integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
				PRIMARY KEY (week_id, progress_user_id))`,
			`CREATE TABLE IF NOT EXISTS public.daily_challenge (
				day text NOT NULL, progress_user_id text NOT NULL, kills integer NOT NULL DEFAULT 0,
				minutes integer NOT NULL DEFAULT 0, best_score integer NOT NULL DEFAULT 0, claimed integer NOT NULL DEFAULT 0,
				PRIMARY KEY (day, progress_user_id))`,
			`CREATE TABLE IF NOT EXISTS public.invite_codes (
				code text PRIMARY KEY, progress_user_id text NOT NULL UNIQUE)`,
			`CREATE TABLE IF NOT EXISTS public.clan_weekly (
				week_id text NOT NULL, clan_name text NOT NULL, points integer NOT NULL DEFAULT 0,
				updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (week_id, clan_name))`,
			`ALTER TABLE public.clan_weekly ENABLE ROW LEVEL SECURITY`,
			`CREATE TABLE IF NOT EXISTS public.invites (
				invitee text PRIMARY KEY, inviter text NOT NULL, registered_at timestamptz NOT NULL DEFAULT now(),
				rewarded boolean NOT NULL DEFAULT false, rewarded_at timestamptz)`,
			`ALTER TABLE public.weekly_points ENABLE ROW LEVEL SECURITY`,
			`ALTER TABLE public.daily_challenge ENABLE ROW LEVEL SECURITY`,
			`ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY`,
			`ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY`,
		}
		for _, s := range stmts {
			_, _ = db.ExecContext(ctx, s)
		}
	})
}

func engageAddWeekly(userID string, pts int) {
	if pts <= 0 || userID == "" {
		return
	}
	db := bossProgressDB()
	if db == nil {
		return
	}
	engageEnsureSchema()
	seasonNamesMu.Lock()
	name := seasonNames[userID]
	seasonNamesMu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	_, err := db.ExecContext(ctx, `INSERT INTO public.weekly_points (week_id, progress_user_id, display_name, points, updated_at)
		VALUES ($1, $2, $3, $4, now())
		ON CONFLICT (week_id, progress_user_id) DO UPDATE
		SET points = public.weekly_points.points + EXCLUDED.points,
		    display_name = CASE WHEN EXCLUDED.display_name <> '' THEN EXCLUDED.display_name ELSE public.weekly_points.display_name END,
		    updated_at = now()`, engageWeekKey(time.Now()), userID, name, pts)
	if err != nil {
		log.Printf("engage: weekly points failed: %v", err)
	}
}

// engageGive adds points to the weekly ranking and the open season.
func engageGive(userID string, pts int) {
	engageAddWeekly(userID, pts)
	seasonAddPoints(userID, pts)
}

type challengeProgress struct {
	Kills, Minutes, Best, Claimed int
}

func engageLoadProgress(userID, day string) challengeProgress {
	var p challengeProgress
	db := bossProgressDB()
	if db == nil || userID == "" {
		return p
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	_ = db.QueryRowContext(ctx, `SELECT kills, minutes, best_score, claimed FROM public.daily_challenge WHERE day = $1 AND progress_user_id = $2`,
		day, userID).Scan(&p.Kills, &p.Minutes, &p.Best, &p.Claimed)
	return p
}

func challengeValue(c challengeDef, p challengeProgress) int {
	switch c.Type {
	case "kills":
		return p.Kills
	case "time":
		return p.Minutes
	default:
		return p.Best
	}
}

// engageOnMatchEnd credits one finished match and tells the player what it was worth.
func engageOnMatchEnd(conn *websocket.Conn, userID string, score, kills uint32, playtime time.Duration) {
	if userID == "" {
		return
	}
	db := bossProgressDB()
	if db == nil {
		return
	}
	engageEnsureSchema()
	now := time.Now()
	base := seasonMatchPoints(score, kills, playtime)
	mult := engageMultiplier(now)
	gain := map[string]interface{}{"base": base, "mult": mult, "kills": kills, "score": score, "secs": int(playtime.Seconds())}
	total := base * mult

	// Daily challenges
	day := engageDayKey(now)
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	_, _ = db.ExecContext(ctx, `INSERT INTO public.daily_challenge (day, progress_user_id, kills, minutes, best_score)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (day, progress_user_id) DO UPDATE
		SET kills = public.daily_challenge.kills + EXCLUDED.kills,
		    minutes = public.daily_challenge.minutes + EXCLUDED.minutes,
		    best_score = GREATEST(public.daily_challenge.best_score, EXCLUDED.best_score)`,
		day, userID, int(kills), int(playtime.Minutes()), int(score))
	cancel()
	prog := engageLoadProgress(userID, day)
	defs := engageChallenges(day)
	newly := 0
	claimed := prog.Claimed
	for i, c := range defs {
		bit := 1 << uint(i)
		if claimed&bit == 0 && challengeValue(c, prog) >= c.Target {
			claimed |= bit
			newly++
		}
	}
	if newly > 0 {
		ctx2, cancel2 := context.WithTimeout(context.Background(), bossDBTimeout)
		_, _ = db.ExecContext(ctx2, `UPDATE public.daily_challenge SET claimed = $3 WHERE day = $1 AND progress_user_id = $2`, day, userID, claimed)
		cancel2()
		bonus := newly * challengeBonusPts * mult
		total += bonus
		gain["challenges"] = newly
		gain["bonus"] = bonus
	}

	// Friend invite: first real match of an invited account pays both sides
	if int(playtime.Minutes()) >= inviteMinMinutes {
		if mine := engageRewardInvite(userID); mine > 0 {
			gain["invite"] = mine
		}
	}

	engageGive(userID, total)
	// The clan the player fights for earns the same points in the weekly clan ranking
	if clan := clanNameOfConn(conn); clan != "" {
		engageAddClan(clan, total)
		gain["clan"] = clan
	}
	gain["total"] = total
	engageSendState(conn, userID, gain)
}

func engageAddClan(name string, pts int) {
	db := bossProgressDB()
	if db == nil || name == "" || pts <= 0 {
		return
	}
	engageEnsureSchema()
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	_, err := db.ExecContext(ctx, `INSERT INTO public.clan_weekly (week_id, clan_name, points, updated_at)
		VALUES ($1, $2, $3, now())
		ON CONFLICT (week_id, clan_name) DO UPDATE SET points = public.clan_weekly.points + EXCLUDED.points, updated_at = now()`,
		engageWeekKey(time.Now()), name, pts)
	if err != nil {
		log.Printf("engage: clan points failed: %v", err)
	}
}

// engageRewardInvite pays the invited account (and its inviter, within the weekly cap). Returns the invitee reward.
func engageRewardInvite(userID string) int {
	db := bossProgressDB()
	if db == nil {
		return 0
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	var inviter string
	err := db.QueryRowContext(ctx, `UPDATE public.invites SET rewarded = true, rewarded_at = now()
		WHERE invitee = $1 AND rewarded = false RETURNING inviter`, userID).Scan(&inviter)
	if err != nil || inviter == "" {
		return 0
	}
	var paid int
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM public.invites WHERE inviter = $1 AND rewarded = true AND rewarded_at >= $2`,
		inviter, time.Now().AddDate(0, 0, -7)).Scan(&paid)
	if paid <= inviteMaxPerWeek {
		engageGive(inviter, inviterRewardPts)
	}
	engageGive(userID, inviteeRewardPts)
	return inviteeRewardPts
}

func engageInviteCode(userID string) string {
	db := bossProgressDB()
	if db == nil || userID == "" {
		return ""
	}
	engageEnsureSchema()
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	var code string
	if db.QueryRowContext(ctx, `SELECT code FROM public.invite_codes WHERE progress_user_id = $1`, userID).Scan(&code) == nil {
		return code
	}
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return ""
	}
	for i := range buf {
		buf[i] = inviteCodeAlphabet[int(buf[i])%len(inviteCodeAlphabet)]
	}
	code = string(buf)
	_, _ = db.ExecContext(ctx, `INSERT INTO public.invite_codes (code, progress_user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, code, userID)
	_ = db.QueryRowContext(ctx, `SELECT code FROM public.invite_codes WHERE progress_user_id = $1`, userID).Scan(&code)
	return code
}

type weeklyRow struct {
	Name   string `json:"n"`
	Points int    `json:"p"`
}

func engageBuildState(userID string, gain map[string]interface{}) map[string]interface{} {
	now := time.Now()
	day := engageDayKey(now)
	week := engageWeekKey(now)
	state := map[string]interface{}{
		"weekend": map[string]interface{}{"on": engageIsWeekend(now), "mult": weekendMultiplier, "boss": game.IsBossSunday()},
		"clans":   []weeklyRow{},
		"week":    week,
		"top":     []weeklyRow{},
	}
	if gain != nil {
		state["gain"] = gain
	}
	defs := engageChallenges(day)
	list := make([]map[string]interface{}, 0, len(defs))
	prog := challengeProgress{}
	db := bossProgressDB()
	if db != nil && userID != "" {
		engageEnsureSchema()
		prog = engageLoadProgress(userID, day)
	}
	for i, c := range defs {
		v := challengeValue(c, prog)
		if v > c.Target {
			v = c.Target
		}
		list = append(list, map[string]interface{}{"t": c.Type, "g": c.Target, "p": v, "d": prog.Claimed&(1<<uint(i)) != 0})
	}
	state["challenges"] = list
	state["bonus"] = challengeBonusPts

	if db == nil {
		return state
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	top := []weeklyRow{}
	if rows, err := db.QueryContext(ctx, `SELECT display_name, points FROM public.weekly_points WHERE week_id = $1 ORDER BY points DESC, updated_at ASC LIMIT $2`, week, weeklyTopSize); err == nil {
		for rows.Next() {
			var r weeklyRow
			if rows.Scan(&r.Name, &r.Points) == nil {
				if strings.TrimSpace(r.Name) == "" {
					r.Name = "Jogador"
				}
				top = append(top, r)
			}
		}
		rows.Close()
	}
	state["top"] = top
	clanTop := []weeklyRow{}
	if crows, err := db.QueryContext(ctx, `SELECT clan_name, points FROM public.clan_weekly WHERE week_id = $1 ORDER BY points DESC, updated_at ASC LIMIT 5`, week); err == nil {
		for crows.Next() {
			var r weeklyRow
			if crows.Scan(&r.Name, &r.Points) == nil {
				clanTop = append(clanTop, r)
			}
		}
		crows.Close()
	}
	state["clans"] = clanTop
	if userID != "" {
		var mine int
		_ = db.QueryRowContext(ctx, `SELECT points FROM public.weekly_points WHERE week_id = $1 AND progress_user_id = $2`, week, userID).Scan(&mine)
		state["points"] = mine
		if mine > 0 {
			var rank int
			_ = db.QueryRowContext(ctx, `SELECT 1 + COUNT(*) FROM public.weekly_points WHERE week_id = $1 AND points > $2`, week, mine).Scan(&rank)
			state["rank"] = rank
		}
		var friends int
		_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM public.invites WHERE inviter = $1 AND rewarded = true`, userID).Scan(&friends)
		state["invite"] = map[string]interface{}{"code": engageInviteCode(userID), "friends": friends, "mine": inviterRewardPts, "friend": inviteeRewardPts}
	}
	return state
}

func engageSendState(conn *websocket.Conn, userID string, gain map[string]interface{}) {
	if conn == nil {
		return
	}
	body, err := json.Marshal(engageBuildState(userID, gain))
	if err != nil {
		return
	}
	sendToClient(conn, EncodeMessage(Message{Type: MessageTypeEngageState, Payload: body}), nil)
}

func engageOnJoin(player *game.Player, userID string) {
	if player == nil || userID == "" {
		return
	}
	go engageSendState(player.Conn, userID, nil)
}

func handleClientEngage(conn *websocket.Conn, payload []byte) {
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player == nil || player.AuthUserID == "" {
		go engageSendState(conn, "", nil)
		return
	}
	go engageSendState(conn, player.AuthUserID, nil)
}

// handleClientInvite: a logged-in account opened an invite link; register who invited it (once).
func handleClientInvite(conn *websocket.Conn, payload []byte) {
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player == nil || player.AuthUserID == "" {
		return
	}
	var req struct {
		C string `json:"c"`
	}
	if json.Unmarshal(payload, &req) != nil {
		return
	}
	code := strings.ToUpper(strings.TrimSpace(req.C))
	if len(code) != 8 {
		return
	}
	db := bossProgressDB()
	if db == nil {
		return
	}
	userID := player.AuthUserID
	go func() {
		engageEnsureSchema()
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		var inviter string
		if db.QueryRowContext(ctx, `SELECT progress_user_id FROM public.invite_codes WHERE code = $1`, code).Scan(&inviter) != nil || inviter == "" || inviter == userID {
			return
		}
		// Only accounts with no match yet can be invited
		var played int
		_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM public.weekly_points WHERE progress_user_id = $1`, userID).Scan(&played)
		var seasons int
		_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM public.season_points WHERE progress_user_id = $1`, userID).Scan(&seasons)
		if played+seasons > 0 {
			return
		}
		_, _ = db.ExecContext(ctx, `INSERT INTO public.invites (invitee, inviter) VALUES ($1, $2) ON CONFLICT DO NOTHING`, userID, inviter)
	}()
}
