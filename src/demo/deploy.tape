# Records src/demo/deploy.gif. Everything is mocked; see src/demo/mock/.
Output src/demo/deploy.gif

Set Shell bash
Set FontSize 44
Set Width 2400
Set Height 2100
Set Padding 36
Set Theme { "name": "Jellybeans", "black": "#929292", "red": "#e27373", "green": "#94b979", "yellow": "#ffba7b", "blue": "#97bedc", "magenta": "#e1c0fa", "cyan": "#00988e", "white": "#dedede", "brightBlack": "#bdbdbd", "brightRed": "#ffa1a1", "brightGreen": "#bddeab", "brightYellow": "#ffdca0", "brightBlue": "#b1d8f6", "brightMagenta": "#fbdaff", "brightCyan": "#1ab2a8", "brightWhite": "#ffffff", "background": "#161616", "foreground": "#e8e8d3", "selection": "#404040", "cursor": "#e8e8d3" }
Set TypingSpeed 60ms

Hide
Type "source src/demo/mock/env.sh && clear" Enter
Show

Sleep 500ms
Type@1ms "curl -fsSL https://raw.githubusercontent.com/zion-off/pop/main/deploy.sh | sh" Sleep 800ms Enter
Sleep 12s
# Install the pop CLI?
Enter
Sleep 6s
# Created a channel and copied its key?
Enter
Sleep 1s
Type "deploys" Sleep 500ms Enter
Sleep 1s
Type "pop_live_4f9c2a71e8b3" Sleep 800ms Enter
Sleep 5s

Hide
Type "pop_demo_cleanup" Enter
Show
