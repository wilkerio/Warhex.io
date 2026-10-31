package game

import "testing"

// Small hits must still wear a shielded boss core down (no rounding to zero).
func TestBossShieldKeepsRemainder(t *testing.T) {
	boss := &Player{IsBoss: true, BossShieldDiv: 50}
	boss.BossShieldAlive.Store(1)
	base := &Base{Owner: boss, Health: Health{Current: 30000, Max: 30000}}
	for i := 0; i < 1000; i++ {
		base.TakeDamage(10) // 10/50 would be 0 with plain integer division
	}
	if got := base.Health.Current; got != 30000-200 {
		t.Fatalf("1000 hits of 10 behind a /50 shield should deal 200 damage, core is at %d", got)
	}
}
