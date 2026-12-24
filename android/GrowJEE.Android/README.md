# GrowJEE Android 1.1

New in 1.1
- Web-matching look: Unbounded / DM Sans / JetBrains Mono, starfield + grid floor (warps during focus), HUD cards, cut-corner buttons, 3D rank crystal (drag to spin, double-tap to burst), XP / rank / streak / missions, spring animations.
- Squads: create or join a friend group with an invite code; weekly Monday-Sunday leaderboard (this week + past weeks), podium, 7-day sparkline per person, hall of fame of past winners.
  Focus minutes come from any log whose note mentions "Focus" (Android timer, Windows app, web focus mode); the last 14 days are uploaded to `focus_days` on each sync.
- Blocker: block any installed app, and websites in common browsers (address-bar based), on top of Reels/Shorts. Blocked things send you Home and show a Back-to-study screen.
  Rules: active during your study hours and during focus timers.

Build: push to GitHub, the Actions workflow produces the debug APK. Not compiled in the authoring sandbox: if the build fails, send the error lines.
Backend: Supabase tables `profiles`, `focus_days`, `study_groups`, `group_members` + RPCs (already applied).
