package network

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/binary"
	"log"
	"server/game"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Boss progress is saved per account in public.boss_progress: how many times the player has
// slain the world boss (permanent tag) and when the Boss Slayer buff ends (so it survives leaving
// the match). Without a Postgres DSN the progress still works for the current match only.

var (
	bossDBOnce sync.Once
	bossDB     *sql.DB
)

const bossDBTimeout = 4 * time.Second

func init() {
	game.OnBossKill = onBossKill
}

func bossProgressDB() *sql.DB {
	bossDBOnce.Do(func() {
		dsn := firstNonEmptyEnv("SUPABASE_DB_URL", "DATABASE_URL", "BOT_DB_URL", "POSTGRES_URL", "PG_DSN")
		if dsn == "" {
			log.Println("boss progress: no Postgres DSN, progress is kept for this match only")
			return
		}
		db, err := sql.Open("postgres", dsn)
		if err != nil {
			log.Printf("boss progress: open failed: %v", err)
			return
		}
		db.SetMaxOpenConns(3)
		db.SetConnMaxLifetime(30 * time.Minute)
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		if err := db.PingContext(ctx); err != nil {
			_ = db.Close()
			log.Printf("boss progress: ping failed: %v", err)
			return
		}
		_, _ = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS public.boss_progress (
			progress_user_id text PRIMARY KEY,
			boss_kills integer NOT NULL DEFAULT 0,
			slayer_until timestamptz,
			updated_at timestamptz NOT NULL DEFAULT now())`)
		_, _ = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS public.boss_wallet (
			wallet_key text PRIMARY KEY,
			points integer NOT NULL DEFAULT 0,
			updated_at timestamptz NOT NULL DEFAULT now())`)
		_, _ = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS public.user_achievements (
			progress_user_id text PRIMARY KEY,
			done jsonb NOT NULL DEFAULT '[]'::jsonb,
			updated_at timestamptz NOT NULL DEFAULT now())`)
		_, _ = db.ExecContext(ctx, `ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY`)
		// Privacy: wallets keyed by a guest IP are deleted after 30 days without use.
		_, _ = db.ExecContext(ctx, `DELETE FROM public.boss_wallet WHERE wallet_key LIKE 'ip:%' AND updated_at < now() - interval '30 days'`)
		bossDB = db
		log.Println("boss progress: database connected")
	})
	return bossDB
}

func loadBossProgress(userID string) (kills int, slayerUntil time.Time, ok bool) {
	db := bossProgressDB()
	if db == nil || userID == "" {
		return 0, time.Time{}, false
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	var until sql.NullTime
	err := db.QueryRowContext(ctx,
		`SELECT boss_kills, slayer_until FROM public.boss_progress WHERE progress_user_id = $1`, userID,
	).Scan(&kills, &until)
	if err == sql.ErrNoRows {
		return 0, time.Time{}, true
	}
	if err != nil {
		log.Printf("boss progress: load failed: %v", err)
		return 0, time.Time{}, false
	}
	if until.Valid {
		slayerUntil = until.Time
	}
	return kills, slayerUntil, true
}

func saveBossProgress(userID string, kills int, slayerUntil time.Time) {
	db := bossProgressDB()
	if db == nil || userID == "" {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	_, err := db.ExecContext(ctx, `INSERT INTO public.boss_progress (progress_user_id, boss_kills, slayer_until, updated_at)
		VALUES ($1, $2, $3, now())
		ON CONFLICT (progress_user_id) DO UPDATE
		SET boss_kills = GREATEST(public.boss_progress.boss_kills, EXCLUDED.boss_kills),
		    slayer_until = EXCLUDED.slayer_until,
		    updated_at = now()`, userID, kills, slayerUntil)
	if err != nil {
		log.Printf("boss progress: save failed: %v", err)
	}
}

// onBossKill runs (in its own goroutine) after a player kills the boss: save it, then tell everyone.
func onBossKill(killer *game.Player) {
	if killer == nil {
		return
	}
	saveBossWallet(killer)
	if userID := killer.AuthUserID; userID != "" {
		saveBossProgress(userID, int(killer.GetBossKills()), killer.GetBossSlayerUntil())
	}
	broadcastBossTag(killer)
}

// applyBossProgressAsync loads the saved progress of a joining player and announces their tag.
func applyBossProgressAsync(player *game.Player, userID string) {
	go func() {
		kills, until, ok := loadBossProgress(userID)
		if !ok || (kills == 0 && until.IsZero()) {
			return
		}
		player.SetBossProgress(uint16(kills), until)
		game.TriggerResourceUpdateEvent(player)
		broadcastBossTag(player)
	}()
}

func encodeBossTag(player *game.Player) []byte {
	buffer := new(bytes.Buffer)
	buffer.WriteByte(byte(player.ID))
	binary.Write(buffer, binary.BigEndian, player.GetBossKills())
	binary.Write(buffer, binary.BigEndian, player.BossSlayerSeconds())
	return EncodeMessage(Message{Type: MessageTypePlayerBossTag, Payload: buffer.Bytes()})
}

func broadcastBossTag(player *game.Player) {
	if player == nil || player.IsBoss {
		return
	}
	broadcastToAll(encodeBossTag(player))
}

// sendAllBossTags tells a joining player which of the players already in the match carry a tag.
func sendAllBossTags(joiner *game.Player) {
	if joiner == nil || joiner.Conn == nil {
		return
	}
	game.State.RLock()
	tagged := make([]*game.Player, 0, 8)
	for _, p := range game.State.Players {
		if p != nil && !p.IsBoss && p.GetBossKills() > 0 {
			tagged = append(tagged, p)
		}
	}
	game.State.RUnlock()
	var toRemove []*websocket.Conn
	for _, p := range tagged {
		sendToClient(joiner.Conn, encodeBossTag(p), &toRemove)
	}
}
