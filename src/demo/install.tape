# Records src/demo/install.gif. Everything is mocked; see src/demo/mock/.
Output src/demo/install.gif

Set Shell bash
Set FontSize 44
Set Width 2400
Set Height 1500
Set Padding 36
Set Theme { "name": "Jellybeans", "black": "#929292", "red": "#e27373", "green": "#94b979", "yellow": "#ffba7b", "blue": "#97bedc", "magenta": "#e1c0fa", "cyan": "#00988e", "white": "#dedede", "brightBlack": "#bdbdbd", "brightRed": "#ffa1a1", "brightGreen": "#bddeab", "brightYellow": "#ffdca0", "brightBlue": "#b1d8f6", "brightMagenta": "#fbdaff", "brightCyan": "#1ab2a8", "brightWhite": "#ffffff", "background": "#161616", "foreground": "#e8e8d3", "selection": "#404040", "cursor": "#e8e8d3" }
Set TypingSpeed 60ms

Hide
Type "source src/demo/mock/env.sh && clear" Enter
Show

Sleep 500ms
Type@1ms "curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/install.sh | sh" Sleep 800ms Enter
Sleep 3s

Sleep 2s
Type "clear" Enter
Type "pop --version" Sleep 500ms Enter
Sleep 1s
Type "pop config url https://pop.acme.workers.dev" Sleep 500ms Enter
Sleep 800ms
Type "pop login deploys" Sleep 500ms Enter
Sleep 800ms
Type "pop_live_4f9c2a71e8b3" Sleep 800ms Enter
Sleep 800ms
Type `pop send --channel deploys "release 1.4 is live"` Sleep 500ms Enter
Sleep 1s
Type "pop logs --channel deploys" Sleep 500ms Enter
Sleep 1.5s
Type `pop ask --channel deploys --option Ship --option Wait "Deploy?"` Sleep 500ms Enter
Sleep 3s

Hide
Type "pop_demo_cleanup" Enter
Show
