package game

import (
	"os"
	"time"
)

var bossEventZone = time.FixedZone("BRT", -3*60*60)

// IsBossSunday: on Sundays (Brasilia time) boss prizes are doubled. BOSS_EVENT_FORCE=on turns it on for testing.
func IsBossSunday() bool {
	if os.Getenv("BOSS_EVENT_FORCE") == "on" {
		return true
	}
	return time.Now().In(bossEventZone).Weekday() == time.Sunday
}
