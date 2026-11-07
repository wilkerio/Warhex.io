package network

import (
	"encoding/json"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"server/game"
)

// The smoke troll: typing /fumaca (or /smoke, /humo) in chat drops a smoke cloud on everybody's
// screen. One use per player every smokeCooldown.
const smokeCooldown = 3 * time.Hour

var (
	smokeMu   sync.Mutex
	smokeLast = map[string]time.Time{}
)

func isSmokeCommand(text string) bool {
	switch strings.ToLower(strings.TrimSpace(text)) {
	case "/fumaca", "/fumaça", "/smoke", "/humo":
		return true
	}
	return false
}

func smokeKey(player *game.Player) string {
	if id := strings.TrimSpace(player.AuthUserID); id != "" {
		return "u:" + strings.ToLower(id)
	}
	return "n:" + strings.ToLower(strings.TrimRight(string(player.Name[:]), string(rune(0))))
}

// handleSmokeCommand returns true when the chat line was the smoke command.
func handleSmokeCommand(conn *websocket.Conn, player *game.Player, text string) bool {
	if !isSmokeCommand(text) {
		return false
	}
	key := smokeKey(player)
	now := time.Now()

	smokeMu.Lock()
	last, used := smokeLast[key]
	wait := smokeCooldown - now.Sub(last)
	if used && wait > 0 {
		smokeMu.Unlock()
		body, _ := json.Marshal(map[string]any{"ok": false, "wait": int(wait.Seconds())})
		sendToClient(conn, EncodeMessage(Message{Type: MessageTypeSmoke, Payload: body}), nil)
		return true
	}
	smokeLast[key] = now
	smokeMu.Unlock()

	name := strings.TrimSpace(strings.Trim(string(player.Name[:]), string(rune(0))))
	reportEasterEgg("code:fumaca", name)
	// The owner (name tagged OWNER_) trolls without a Discord announcement, like the other easter eggs.
	if !strings.HasPrefix(strings.ToUpper(name), "OWNER_") {
		go announceSmoke(name)
	}
	body, _ := json.Marshal(map[string]any{"ok": true, "n": name})
	broadcastToAll(EncodeMessage(Message{Type: MessageTypeSmoke, Payload: body}))
	return true
}
