package network

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"server/game"
	"strings"

	"github.com/gorilla/websocket"
)

// Account level shown on other players' cores, and the achievements a player unlocked.
//
// Level: for logged-in players the server reads it from public.users (authoritative). Without a
// database (local development) it accepts the level the client reports, clamped to 1..maxAccountLevel.
// Achievements: the client sends the ids it unlocked; the server keeps only known ids, saves them in
// public.user_achievements and the Discord /perfil command reads them from there.

const maxAccountLevel = 40

var knownAchievementIDs = map[string]struct{}{
	"builds50": {}, "builds300": {}, "turrets25": {}, "kills1": {}, "kills25": {}, "kills100": {},
	"time5": {}, "time15": {}, "score5k": {}, "score20k": {}, "matches10": {},
	"boss1": {}, "bossAssist": {}, "boss3": {},
}

func clampLevel(n int) uint32 {
	if n < 1 {
		return 1
	}
	if n > maxAccountLevel {
		return maxAccountLevel
	}
	return uint32(n)
}

func encodePlayerLevel(player *game.Player) []byte {
	buffer := new(bytes.Buffer)
	buffer.WriteByte(byte(player.ID))
	// Level is 1..40, so the top bit is free: it carries the supporter badge
	levelByte := byte(player.AccountLevel.Load())
	if player.Supporter.Load() {
		levelByte |= 0x80
	}
	buffer.WriteByte(levelByte)
	return EncodeMessage(Message{Type: MessageTypePlayerLevel, Payload: buffer.Bytes()})
}

func broadcastPlayerLevel(player *game.Player) {
	if player == nil || player.IsBoss || player.AccountLevel.Load() == 0 {
		return
	}
	broadcastToAll(encodePlayerLevel(player))
}

// sendAllLevels tells a joining player the level of everyone already in the match.
func sendAllLevels(joiner *game.Player) {
	if joiner == nil || joiner.Conn == nil {
		return
	}
	game.State.RLock()
	known := make([]*game.Player, 0, 16)
	for _, p := range game.State.Players {
		if p != nil && !p.IsBoss && p.AccountLevel.Load() > 0 {
			known = append(known, p)
		}
	}
	game.State.RUnlock()
	var toRemove []*websocket.Conn
	for _, p := range known {
		sendToClient(joiner.Conn, encodePlayerLevel(p), &toRemove)
	}
}

// loadAccountLevelAsync reads a logged-in player's level from the database and announces it.
func loadAccountLevelAsync(player *game.Player, progressUserID string) {
	if player == nil || progressUserID == "" {
		return
	}
	go func() {
		db := bossProgressDB()
		if db == nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		var level sql.NullInt64
		err := db.QueryRowContext(ctx,
			`SELECT NULLIF(progression->>'level','')::int FROM public.users WHERE id::text = $1`, progressUserID,
		).Scan(&level)
		if err != nil && err != sql.ErrNoRows {
			log.Printf("account level: load failed: %v", err)
			return
		}
		lv := uint32(1)
		if level.Valid {
			lv = clampLevel(int(level.Int64))
		}
		player.AccountLevel.Store(lv)

		// Supporter: holds a skin that the Discord roles (Apoiador / Server Booster) unlocked
		var supporter bool
		serr := db.QueryRowContext(ctx,
			`SELECT EXISTS (SELECT 1 FROM public.user_skins WHERE user_id::text = $1 AND unlock_method LIKE 'role%' AND skin_name IN ('Sakura','Abyss','Synthwave','Emerald','Halo'))`, progressUserID,
		).Scan(&supporter)
		if serr != nil {
			log.Printf("account supporter: load failed: %v", serr)
		}
		player.Supporter.Store(supporter)
		broadcastPlayerLevel(player)
	}()
}

// handleClientLevel: development fallback, only used when there is no database to ask.
func handleClientLevel(conn *websocket.Conn, payload []byte) {
	if len(payload) == 0 || len(payload) > 40 {
		return
	}
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player.IsBot || bossProgressDB() != nil {
		return
	}
	var msg struct {
		Level int `json:"lv"`
	}
	if err := json.Unmarshal(payload, &msg); err != nil {
		return
	}
	player.AccountLevel.Store(clampLevel(msg.Level))
	broadcastPlayerLevel(player)
}

// handleClientAchievements saves the ids a logged-in player reports as unlocked.
func handleClientAchievements(conn *websocket.Conn, payload []byte) {
	if len(payload) == 0 || len(payload) > 600 {
		return
	}
	userData, ok := GetUserDataByConn(conn)
	if !ok {
		return
	}
	progressUserID := strings.TrimSpace(userData.ProgressUserID())
	if progressUserID == "" {
		return
	}
	var msg struct {
		Done []string `json:"done"`
	}
	if err := json.Unmarshal(payload, &msg); err != nil {
		return
	}
	seen := map[string]struct{}{}
	clean := make([]string, 0, len(msg.Done))
	for _, id := range msg.Done {
		if _, known := knownAchievementIDs[id]; !known {
			continue
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}
		clean = append(clean, id)
	}
	if len(clean) == 0 {
		return
	}
	go saveAchievements(progressUserID, clean)
}

func saveAchievements(progressUserID string, done []string) {
	db := bossProgressDB()
	if db == nil {
		return
	}
	body, err := json.Marshal(done)
	if err != nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	// Achievements never go away: merge with what is already saved.
	_, err = db.ExecContext(ctx, `INSERT INTO public.user_achievements (progress_user_id, done, updated_at)
		VALUES ($1, $2::jsonb, now())
		ON CONFLICT (progress_user_id) DO UPDATE
		SET done = (
			SELECT COALESCE(jsonb_agg(DISTINCT v), '[]'::jsonb)
			FROM jsonb_array_elements_text(public.user_achievements.done || EXCLUDED.done) AS t(v)
		), updated_at = now()`, progressUserID, string(body))
	if err != nil {
		log.Printf("achievements: save failed: %v", err)
	}
}
