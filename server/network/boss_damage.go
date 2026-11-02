package network

import (
	"encoding/json"
	"strings"
	"time"

	"server/game"
)

func init() {
	go bossDamageLoop()
}

// bossDamageLoop tells every client who hits each world boss the hardest, every couple of seconds.
func bossDamageLoop() {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	for range ticker.C {
		game.State.RLock()
		bosses := make([]*game.Player, 0, 3)
		for _, player := range game.State.Players {
			if player != nil && player.IsBoss && !player.IsMarkedForRemoval() {
				bosses = append(bosses, player)
			}
		}
		game.State.RUnlock()

		for _, boss := range bosses {
			top := boss.BossDamageRanking(5)
			if len(top) == 0 {
				continue
			}
			name := strings.ToUpper(strings.TrimSpace(strings.Trim(string(boss.Name[:]), string(rune(0)))))
			body, err := json.Marshal(map[string]any{"boss": name, "top": top})
			if err != nil {
				continue
			}
			broadcastToAll(EncodeMessage(Message{Type: MessageTypeBossDamage, Payload: body}))
		}
	}
}
