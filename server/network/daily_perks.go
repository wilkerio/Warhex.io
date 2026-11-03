package network

import (
	"encoding/json"
	"log"
	"server/game"
	"time"

	"github.com/gorilla/websocket"
)

// Check-in perks: every few days of the streak unlock a bullet effect (seen by everybody) or a bush
// colour (only on the owner's screen). Owned = the account's best streak reached that day, so nothing
// extra is stored besides what is equipped. Same ids and order as FX / BUSH in DailyRewards.js.

type dailyPerk struct {
	Day int
	ID  string
}

var dailyFx = []dailyPerk{
	{1, "faisca"}, {4, "gelo"}, {6, "fogo"}, {8, "neon"},
	{12, "veneno"}, {16, "arcoiris"}, {20, "estelar"}, {30, "dourado"},
}

var dailyBush = []dailyPerk{
	{2, "outono"}, {3, "neve"}, {5, "neon"}, {9, "cristal"},
	{11, "sakura"}, {13, "lava"}, {15, "aurora"}, {25, "noite"},
}

var dailyFxOf = map[game.ID]byte{} // player id -> equipped effect index (1-based), guarded by dailyMu

func dailyPerkDay(list []dailyPerk, id string) int {
	for _, p := range list {
		if p.ID == id {
			return p.Day
		}
	}
	return 0
}

func dailyFxIndex(id string) byte {
	for i, p := range dailyFx {
		if p.ID == id {
			return byte(i + 1)
		}
	}
	return 0
}

// dailyFreshPerks lists the perks that unlocked when the best streak went from old to now ("fx:gelo").
func dailyFreshPerks(old, now int) []string {
	out := []string{}
	for _, p := range dailyFx {
		if p.Day > old && p.Day <= now {
			out = append(out, "fx:"+p.ID)
		}
	}
	for _, p := range dailyBush {
		if p.Day > old && p.Day <= now {
			out = append(out, "bush:"+p.ID)
		}
	}
	return out
}

func encodeDailyFx(playerID game.ID, idx byte) []byte {
	return EncodeMessage(Message{Type: MessageTypePlayerFx, Payload: []byte{byte(playerID), idx}})
}

func dailySetFxOf(player *game.Player, idx byte) {
	dailyMu.Lock()
	if idx == 0 {
		delete(dailyFxOf, player.ID)
	} else {
		dailyFxOf[player.ID] = idx
	}
	dailyMu.Unlock()
	broadcastToAll(encodeDailyFx(player.ID, idx))
}

// sendAllFx tells a joining player which bullet effect every player in the match uses.
func sendAllFx(joiner *game.Player) {
	if joiner == nil || joiner.Conn == nil {
		return
	}
	dailyMu.Lock()
	msgs := make([][]byte, 0, len(dailyFxOf))
	for id, idx := range dailyFxOf {
		msgs = append(msgs, encodeDailyFx(id, idx))
	}
	dailyMu.Unlock()
	for _, m := range msgs {
		sendToClient(joiner.Conn, m, nil)
	}
}

// handleClientPerkEquip: {k:"fx"|"bush", id:"" or an unlocked perk}.
func handleClientPerkEquip(conn *websocket.Conn, payload []byte) {
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player == nil || player.AuthUserID == "" {
		return
	}
	var req struct {
		K  string `json:"k"`
		ID string `json:"id"`
	}
	if json.Unmarshal(payload, &req) != nil || (req.K != "fx" && req.K != "bush") {
		return
	}
	log.Printf("daily perk: %s=%q owner=%v", req.K, req.ID, game.IsOwnerUserID(player.AuthUserID))
	list := dailyFx
	if req.K == "bush" {
		list = dailyBush
	}
	today := dailyDayKey(time.Now())
	dailyMu.Lock()
	st := dailyStates[player.AuthUserID]
	if st == nil {
		dailyMu.Unlock()
		return
	}
	if req.ID != "" {
		day := dailyPerkDay(list, req.ID)
		if day == 0 || (st.Best < day && !game.IsOwnerUserID(player.AuthUserID)) {
			dailyMu.Unlock()
			return
		}
	}
	if req.K == "fx" {
		st.Fx = req.ID
	} else {
		st.Bush = req.ID
	}
	cp := *st
	st.lastSave = time.Now()
	st.dirty = false
	view := dailyView(st, today)
	fxIdx := dailyFxIndex(st.Fx)
	dailyMu.Unlock()

	go dailySave(player.AuthUserID, cp)
	dailySendState(conn, view, nil)
	if req.K == "fx" {
		dailySetFxOf(player, fxIdx)
	}
}
