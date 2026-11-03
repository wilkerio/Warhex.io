package network

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"server/game"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Seasons: a limited-time event where finished matches earn season points. Points unlock themed
// skins (tiers), and the top of the ranking is shown to everybody. The server computes the points
// from the match result, so the client can't grant itself any. Add a season by appending to
// `seasons`; once earned, a tier skin is kept after the season ends.

type seasonTier struct {
	Points int    `json:"p"`
	Skin   int    `json:"s"`
	Name   string `json:"n"`
	File   string `json:"f"` // skin image file name (client/assets/skins/legendary)
}

type seasonDef struct {
	ID    string
	Name  string
	Icon  string
	Start time.Time
	End   time.Time
	Tiers []seasonTier
}

var seasonZone = time.FixedZone("BRT", -3*60*60)

var seasons = []seasonDef{
	{
		ID:    "natal-2026",
		Name:  "Temporada de Natal",
		Icon:  "🎄",
		Start: time.Date(2026, 12, 1, 0, 0, 0, 0, seasonZone),
		End:   time.Date(2027, 1, 7, 0, 0, 0, 0, seasonZone),
		Tiers: []seasonTier{
				{100, 57, "Gorro de Natal", "Natal_01"},
				{300, 58, "Floco de Neve", "Natal_02"},
				{700, 59, "Presente", "Natal_03"},
				{1500, 60, "Papai Noel Hex", "Natal_04"},
		},
	},
	{
		ID:    "carnaval-2027",
		Name:  "Temporada de Carnaval",
		Icon:  "🎭",
		Start: time.Date(2027, 1, 29, 0, 0, 0, 0, seasonZone),
		End:   time.Date(2027, 2, 15, 0, 0, 0, 0, seasonZone),
		Tiers: []seasonTier{
				{100, 61, "Confete", "Carnaval_01"},
				{300, 62, "Máscara", "Carnaval_02"},
				{700, 63, "Samba", "Carnaval_03"},
				{1500, 64, "Rei Momo Hex", "Carnaval_04"},
		},
	},
	{
		ID:    "pascoa-2027",
		Name:  "Temporada de Páscoa",
		Icon:  "🐰",
		Start: time.Date(2027, 3, 14, 0, 0, 0, 0, seasonZone),
		End:   time.Date(2027, 4, 5, 0, 0, 0, 0, seasonZone),
		Tiers: []seasonTier{
				{100, 65, "Ovo Colorido", "Pascoa_01"},
				{300, 66, "Coelhinho", "Pascoa_02"},
				{700, 67, "Cenoura", "Pascoa_03"},
				{1500, 68, "Coelho Dourado Hex", "Pascoa_04"},
		},
	},
	{
		ID:    "junina-2027",
		Name:  "Temporada Junina",
		Icon:  "🔥",
		Start: time.Date(2027, 6, 5, 0, 0, 0, 0, seasonZone),
		End:   time.Date(2027, 7, 6, 0, 0, 0, 0, seasonZone),
		Tiers: []seasonTier{
				{100, 69, "Bandeirinhas", "Junina_01"},
				{300, 70, "Fogueira", "Junina_02"},
				{700, 71, "Milho", "Junina_03"},
				{1500, 72, "Chapéu de Palha Hex", "Junina_04"},
		},
	},
	{
		ID:    "halloween-2027",
		Name:  "Temporada de Halloween",
		Icon:  "🎃",
		Start: time.Date(2027, 10, 10, 0, 0, 0, 0, seasonZone),
		End:   time.Date(2027, 11, 2, 0, 0, 0, 0, seasonZone),
		Tiers: []seasonTier{
				{100, 73, "Abóbora", "Halloween_01"},
				{300, 74, "Teia", "Halloween_02"},
				{700, 75, "Fantasminha", "Halloween_03"},
				{1500, 76, "Bruxa Hex", "Halloween_04"},
		},
	},
}

const (
	seasonMaxPerMatch = 400
	seasonTopSize     = 10
)

var (
	seasonSchemaOnce sync.Once
	seasonNamesMu    sync.Mutex
	seasonNames      = map[string]string{} // user id -> display name (shown in the ranking)
)

// SEASON_FORCE=<season id> keeps that season open (for testing before its dates).
func seasonIsActive(s seasonDef, now time.Time) bool {
	if force := strings.TrimSpace(os.Getenv("SEASON_FORCE")); force != "" && force == s.ID {
		return true
	}
	return !now.Before(s.Start) && now.Before(s.End)
}

func seasonCurrent(now time.Time) *seasonDef {
	for i := range seasons {
		if seasonIsActive(seasons[i], now) {
			return &seasons[i]
		}
	}
	return nil
}

// nextSeason is the closest one that has not started yet (shown as "coming soon").
func seasonUpcoming(now time.Time) *seasonDef {
	var best *seasonDef
	for i := range seasons {
		if seasons[i].Start.After(now) && (best == nil || seasons[i].Start.Before(best.Start)) {
			best = &seasons[i]
		}
	}
	return best
}

func seasonEnsureSchema() {
	seasonSchemaOnce.Do(func() {
		db := bossProgressDB()
		if db == nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		_, _ = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS public.season_points (
			season_id text NOT NULL,
			progress_user_id text NOT NULL,
			display_name text NOT NULL DEFAULT '',
			points integer NOT NULL DEFAULT 0,
			updated_at timestamptz NOT NULL DEFAULT now(),
			PRIMARY KEY (season_id, progress_user_id))`)
		_, _ = db.ExecContext(ctx, `ALTER TABLE public.season_points ENABLE ROW LEVEL SECURITY`)
	})
}

func seasonMatchPoints(score uint32, kills uint32, playtime time.Duration) int {
	pts := int(kills)*5 + int(score/20000) + int(playtime.Minutes())
	if pts > seasonMaxPerMatch {
		pts = seasonMaxPerMatch
	}
	if pts < 0 {
		pts = 0
	}
	return pts
}

func seasonRememberName(userID, name string) {
	name = strings.TrimSpace(name)
	if userID == "" || name == "" {
		return
	}
	if len(name) > 24 {
		name = name[:24]
	}
	seasonNamesMu.Lock()
	seasonNames[userID] = name
	seasonNamesMu.Unlock()
}

// seasonAddPoints credits points to the account (no-op outside a season or without DB).
func seasonAddPoints(userID string, pts int) {
	s := seasonCurrent(time.Now())
	if s == nil || userID == "" {
		return
	}
	if pts <= 0 {
		return
	}
	db := bossProgressDB()
	if db == nil {
		return
	}
	seasonEnsureSchema()
	seasonNamesMu.Lock()
	name := seasonNames[userID]
	seasonNamesMu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	_, err := db.ExecContext(ctx, `INSERT INTO public.season_points (season_id, progress_user_id, display_name, points, updated_at)
		VALUES ($1, $2, $3, $4, now())
		ON CONFLICT (season_id, progress_user_id) DO UPDATE
		SET points = public.season_points.points + EXCLUDED.points,
		    display_name = CASE WHEN EXCLUDED.display_name <> '' THEN EXCLUDED.display_name ELSE public.season_points.display_name END,
		    updated_at = now()`, s.ID, userID, name, pts)
	if err != nil {
		log.Printf("season: add points failed: %v", err)
	}
}

type seasonTopRow struct {
	Name   string `json:"n"`
	Points int    `json:"p"`
}

// seasonBuildState is what one account sees: the season, own points/rank, ranking and kept skins.
func seasonBuildState(userID string) map[string]interface{} {
	now := time.Now()
	state := map[string]interface{}{"active": false, "skins": []int{}}
	cur := seasonCurrent(now)
	up := seasonUpcoming(now)
	show := cur
	if show == nil {
		show = up
	}
	if show != nil {
		state["id"] = show.ID
		state["name"] = show.Name
		state["icon"] = show.Icon
		state["start"] = show.Start.Unix()
		state["end"] = show.End.Unix()
		state["tiers"] = show.Tiers
	}
	state["active"] = cur != nil

	db := bossProgressDB()
	if db == nil || userID == "" {
		state["points"] = 0
		state["top"] = []seasonTopRow{}
		return state
	}
	seasonEnsureSchema()
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()

	// Skins kept from every season the account reached a tier in.
	owned := []int{}
	rows, err := db.QueryContext(ctx, `SELECT season_id, points FROM public.season_points WHERE progress_user_id = $1`, userID)
	if err == nil {
		for rows.Next() {
			var sid string
			var pts int
			if rows.Scan(&sid, &pts) != nil {
				continue
			}
			for _, s := range seasons {
				if s.ID != sid {
					continue
				}
				for _, t := range s.Tiers {
					if pts >= t.Points {
						owned = append(owned, t.Skin)
					}
				}
			}
		}
		rows.Close()
	}
	sort.Ints(owned)
	state["skins"] = owned

	if show == nil {
		state["points"] = 0
		state["top"] = []seasonTopRow{}
		return state
	}
	var mine int
	_ = db.QueryRowContext(ctx, `SELECT points FROM public.season_points WHERE season_id = $1 AND progress_user_id = $2`, show.ID, userID).Scan(&mine)
	state["points"] = mine
	var rank int
	if mine > 0 {
		_ = db.QueryRowContext(ctx, `SELECT 1 + COUNT(*) FROM public.season_points WHERE season_id = $1 AND points > $2`, show.ID, mine).Scan(&rank)
		state["rank"] = rank
	}
	top := []seasonTopRow{}
	trows, err := db.QueryContext(ctx, `SELECT display_name, points FROM public.season_points WHERE season_id = $1 ORDER BY points DESC, updated_at ASC LIMIT $2`, show.ID, seasonTopSize)
	if err == nil {
		for trows.Next() {
			var r seasonTopRow
			if trows.Scan(&r.Name, &r.Points) == nil {
				if strings.TrimSpace(r.Name) == "" {
					r.Name = "Jogador"
				}
				top = append(top, r)
			}
		}
		trows.Close()
	}
	state["top"] = top
	return state
}

func seasonSendState(conn *websocket.Conn, userID string) {
	if conn == nil {
		return
	}
	body, err := json.Marshal(seasonBuildState(userID))
	if err != nil {
		return
	}
	sendToClient(conn, EncodeMessage(Message{Type: MessageTypeSeasonState, Payload: body}), nil)
}

// seasonOnJoin remembers the name for the ranking and sends the state (with the kept skins) to the player.
func seasonOnJoin(player *game.Player, userID string) {
	if player == nil || userID == "" {
		return
	}
	seasonRememberName(userID, strings.TrimFunc(string(player.Name[:]), func(r rune) bool { return r == 0 || r == 32 }))
	go seasonSendState(player.Conn, userID)
}

// handleClientSeason: the player opened the season panel; reply with fresh points and ranking.
func handleClientSeason(conn *websocket.Conn, payload []byte) {
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player == nil || player.AuthUserID == "" {
		// Guests still see the season and the ranking, just no personal points.
		go seasonSendState(conn, "")
		return
	}
	go seasonSendState(conn, player.AuthUserID)
}
