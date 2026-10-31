package network

import (
	"server/game"

	"github.com/gorilla/websocket"
)

// handleClientSetRally sets (or clears) the rally point of one of the player's barracks.
// Units that spawn there afterwards walk straight to that point.
func handleClientSetRally(conn *websocket.Conn, payload []byte) {
	if len(payload) < 2 {
		return
	}
	player, ok := game.GetPlayerByConn(conn)
	if !ok {
		return
	}
	player.SetLastActivity()

	barracksID := game.ID(payload[0])
	set := payload[1] == 1

	player.Base.RLock()
	building, exists := player.Base.Buildings[barracksID]
	player.Base.RUnlock()
	if !exists || building == nil || building.IsMarkedForRemoval() || building.Type != game.BARRACKS {
		return
	}

	if !set {
		building.Lock()
		building.HasRally = false
		building.Unlock()
		return
	}
	if len(payload) < 6 {
		return
	}
	const mapEdgeSafetyMargin int16 = 120
	target := game.ClampPositionIntToMap(getPositionIntFromPayload(payload[2:]), mapEdgeSafetyMargin)
	targetFloat := clampTargetToDuelArena(player, game.IntToFloat(target))
	targetFloat = clampTargetAgainstForeignDuelArenas(player, targetFloat)

	building.Lock()
	building.HasRally = true
	building.RallyPoint = targetFloat
	building.Unlock()
}
