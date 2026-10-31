package network

import (
	"strings"
	"sync"

	"server/game"
)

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

// claimBossWallet gives a joining player the balance their wallet already holds, or opens the wallet with the starting points.
func claimBossWallet(player *game.Player, key string) {
	if key == "" {
		return
	}
	player.WalletKey = key
	bossWalletMu.Lock()
	defer bossWalletMu.Unlock()
	if balance, ok := bossWallet[key]; ok {
		player.SetBossPoints(balance)
		return
	}
	bossWallet[key] = player.GetBossPoints()
}

// saveBossWallet stores the player's current balance; call it after every spend or prize.
func saveBossWallet(player *game.Player) {
	if player == nil || player.WalletKey == "" {
		return
	}
	bossWalletMu.Lock()
	bossWallet[player.WalletKey] = player.GetBossPoints()
	bossWalletMu.Unlock()
}
