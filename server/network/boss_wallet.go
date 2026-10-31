package network

import (
	"context"
	"log"
	"strings"
	"sync"

	"server/game"
)

// With a Postgres DSN the wallet is also kept in public.boss_wallet, so it survives server restarts.
// Boss points belong to an account (or to the IP, for guests), not to a connection, so logging out and
// back in cannot refill the free starting points. The wallet lives in memory for as long as the server runs.
var (
	bossWalletMu sync.Mutex
	bossWallet   = map[string]uint8{}
)

func bossWalletKey(userData UserData) string {
	if id := strings.TrimSpace(userData.ProgressUserID()); id != "" {
		return "u:" + id
	}
	if ip := strings.TrimSpace(userData.ClientIP); ip != "" {
		return "ip:" + ip
	}
	return ""
}

func init() {
	game.OnBossPoints = saveBossWallet
}

// claimBossWallet gives a joining player the balance their wallet already holds, or opens the wallet with the starting points.
func claimBossWallet(player *game.Player, key string) {
	if key == "" {
		return
	}
	player.WalletKey = key
	bossWalletMu.Lock()
	balance, ok := bossWallet[key]
	if !ok {
		bossWallet[key] = player.GetBossPoints()
	}
	bossWalletMu.Unlock()
	if ok {
		player.SetBossPoints(balance)
		return
	}
	// First time this server sees the wallet: ask the database, then tell the player.
	go func() {
		db := bossProgressDB()
		if db == nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
		defer cancel()
		var points int
		err := db.QueryRowContext(ctx, `SELECT points FROM public.boss_wallet WHERE wallet_key = $1`, key).Scan(&points)
		if err != nil {
			if err.Error() != "sql: no rows in result set" {
				log.Printf("boss wallet: load failed: %v", err)
			}
			persistBossWallet(key, player.GetBossPoints())
			return
		}
		player.SetBossPoints(uint8(points))
		bossWalletMu.Lock()
		bossWallet[key] = player.GetBossPoints()
		bossWalletMu.Unlock()
		sendResourceUpdate(player)
	}()
}

func persistBossWallet(key string, points uint8) {
	db := bossProgressDB()
	if db == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), bossDBTimeout)
	defer cancel()
	_, err := db.ExecContext(ctx, `INSERT INTO public.boss_wallet (wallet_key, points, updated_at)
		VALUES ($1, $2, now())
		ON CONFLICT (wallet_key) DO UPDATE SET points = EXCLUDED.points, updated_at = now()`, key, int(points))
	if err != nil {
		log.Printf("boss wallet: save failed: %v", err)
	}
}

// saveBossWallet stores the player's current balance; call it after every spend or prize.
func saveBossWallet(player *game.Player) {
	if player == nil || player.WalletKey == "" {
		return
	}
	points := player.GetBossPoints()
	bossWalletMu.Lock()
	bossWallet[player.WalletKey] = points
	bossWalletMu.Unlock()
	go persistBossWallet(player.WalletKey, points)
}
