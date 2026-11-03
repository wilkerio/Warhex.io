package game

// BetrayalStrike destroys the victim's Commander on behalf of the traitor (clan betrayal).
// It reuses the normal unit destruction path, so the kill is rewarded and broadcast like any other.
func BetrayalStrike(killer *Player, victim *Player) bool {
	if victim == nil {
		return false
	}
	var commander *Unit
	victim.RLock()
	for _, u := range victim.Units {
		if u != nil && u.Type == COMMANDER {
			commander = u
			break
		}
	}
	victim.RUnlock()
	if commander == nil {
		return false
	}
	handleUnitDestroyed(commander, killer)
	return true
}

// GrantPower adds Aura to a player (capped by their capacity).
func GrantPower(p *Player, amount uint16) {
	if p == nil || amount == 0 {
		return
	}
	p.Resources.Power.Increment(amount)
}
