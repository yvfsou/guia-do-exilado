import type { HelpSection } from './help-types';

export const HELP_EN: HelpSection[] = [
  {
    id: 'inicio',
    group: 'start',
    icon: 'compass',
    title: 'Getting started',
    intro: 'Guia do Exilado is a companion tool for Path of Exile 2. Here, you will learn how to use everything it offers.',
    blocks: [
      { t: 'h', text: 'Connect to the game' },
      {
        t: 'p',
        text: 'The app follows the game through the **log file** (Client.txt), which PoE2 writes on its own. It finds this file automatically in Steam, GGG and Epic installs.',
      },
      {
        t: 'steps',
        items: [
          'Open Guia do Exilado, then the game.',
          'Log in with a character. The app footer shows **Following your game**, with the character name, class and level.',
          'If the footer says the log was not found, pick the Client.txt file in **Settings → Integrations**.',
        ],
      },
      { t: 'demo', demo: 'status', caption: 'Footer with the game connected: character, level and campaign timer.' },
      { t: 'h', text: 'Display mode' },
      {
        t: 'p',
        text: 'The panels on top of the game only show with PoE2 in **windowed** or **borderless fullscreen** mode. In exclusive fullscreen, Windows does not let any window stay on top.',
      },
      { t: 'h', text: 'App language and game language' },
      {
        t: 'list',
        items: [
          '**App language**: Portuguese or English. Applies to menus, buttons and explanations.',
          '**Game language**: English (default) or Portuguese. Applies to everything from the game: items, currency, gems, modifiers, areas and bosses.',
        ],
      },
      { t: 'tip', text: 'Pick the same language as your PoE2 client. Regex searches and item reading depend on it.' },
      { t: 'goto', label: 'Open Settings → General & interface', route: '/configuracoes?s=interface' },
      { t: 'h', text: 'Open the app during a run' },
      {
        t: 'p',
        text: 'With the game in focus, **hold** [[hk:guideHold]] or press [[hk:openGuide]]. The Guide shows up on top of the game without pausing it. A quick tap on the hold key still works normally in the game. Both keys can be changed in **Settings → Hotkeys**. Clicking back on the game hides the Guide.',
      },
      { t: 'h', text: 'Closing and updating' },
      {
        t: 'list',
        items: [
          'The window **X** only hides the app. To quit, use **Quit** on the tray icon, next to the Windows clock.',
          'When a new version is out, the footer shows a notice with an **Install** button. The same button is in **Settings → Version**.',
          'Settings, saved searches, builds and notes stay after updating.',
        ],
      },
    ],
  },
  {
    id: 'atalhos',
    group: 'start',
    icon: 'keyboard',
    title: 'Quick hotkeys',
    intro: 'Every Guia do Exilado key, as it is set right now. The hotkeys only work with the game open on screen; outside of it, your keys work as usual.',
    blocks: [
      { t: 'h', text: 'General' },
      {
        t: 'keys',
        rows: [
          { hk: 'guideHold', text: 'Holding it opens the Guide on top of the game.' },
          { hk: 'openGuide', text: 'Opens the Guide on top of the game.' },
          { hk: 'toggleHud', text: 'Shows or hides the Act Tracker (campaign HUD).' },
        ],
      },
      { t: 'h', text: 'Items and prices' },
      {
        t: 'keys',
        rows: [
          { hk: 'omnikey', text: 'Shows information about the item, Waystone, gems or emotions.' },
          { hk: 'priceCheck', text: 'Checks the price (closes when the mouse moves away).' },
          { hk: 'priceLocked', text: 'Checks the price (stays on screen).' },
          { hk: 'pobCompare', text: 'Shows whether the item improves your build.' },
          { hk: 'stashPrices', text: 'Shows stash prices (hold).' },
          { hk: 'runeshape', text: 'Shows the rune rewards.' },
        ],
      },
      { t: 'h', text: 'Campaign and maps' },
      {
        t: 'keys',
        rows: [
          { hk: 'regexMenu', text: 'Opens the quick search menu.' },
          { hk: 'zoneLayouts', text: 'Shows the area layouts.' },
          { hk: 'passiveTree', text: 'Shows the build tree on top of the game.' },
          { hk: 'next', text: 'Moves to the next campaign step.' },
          { hk: 'prev', text: 'Goes back to the previous campaign step.' },
          { hk: 'pause', text: 'Pauses or resumes the timer.' },
        ],
      },
      { t: 'h', text: 'Chat' },
      {
        t: 'keys',
        rows: [
          { hk: 'macroMenu', text: 'Opens the macro menu.' },
          { hk: 'hideout', text: 'Goes to your hideout.' },
        ],
      },
      { t: 'tip', text: '**Tip:** to change or turn off a key, go to **Settings → Hotkeys**.' },
      { t: 'goto', label: 'Customize hotkeys', route: '/configuracoes?s=hotkeys' },
    ],
  },
  {
    id: 'campanha',
    group: 'tabs',
    icon: 'map',
    title: 'Campaign',
    intro: 'The Campaign tab follows the run through the acts. The guide moves forward on its own by reading the game log: nothing needs to be checked off.',
    blocks: [
      { t: 'h', text: 'Progress' },
      {
        t: 'list',
        items: [
          '**On the left**, the act route, area by area. The arrows next to the name switch acts and the **i** shows the icon legend (boss, reward, town, waypoint).',
          '**On the right**, the **current objective**, the permanent bonus available there and the next destination.',
          '**At the bottom**, the progress bar for each act and the timer.',
          '**Back** and **Next step** adjust the guide by hand when needed.',
        ],
      },
      { t: 'h', text: 'How the guide moves forward' },
      {
        t: 'list',
        items: [
          'Entering the step destination moves the guide to the next step.',
          'Skipping steps is fine: entering an area further ahead catches the guide up.',
          'Dying or going back to a checkpoint does not count as progress.',
          'Optional content (extra bosses, chests) shows with the step, without changing the route.',
        ],
      },
      { t: 'h', text: 'Area layouts' },
      {
        t: 'p',
        text: 'In the current objective, **View area layouts** shows the possible maps of the area. Click the one that matches your minimap: the Guide remembers the choice. In the game, the same panel opens on top of the screen with [[hk:zoneLayouts]].',
      },
      { t: 'h', text: 'Rewards' },
      {
        t: 'p',
        text: 'A list of every permanent campaign bonus (passive points, Spirit, resistances, life and more), in act order. The **Should have by now** and **Still to get** filters show what was left behind and what comes next. The list follows the current step on its own.',
      },
      { t: 'h', text: 'Performance and timer' },
      {
        t: 'p',
        text: 'The **Performance** view shows the time of each act, the record, the difference and the deaths of the run. **Export** saves it all to a spreadsheet, copies a summary ready to paste on Discord or saves a data file. The timer pauses on its own when the game loses focus, when the character stands still and on the login screen. The rules are in **Settings → Campaign**.',
      },
      { t: 'h', text: 'HUD' },
      {
        t: 'p',
        text: 'The current step also shows on top of the game, in a small panel called the **HUD**. Clicks go through the panel: only the buttons take the mouse. Drag it by the small square in the corner and close it with the X.',
      },
      { t: 'demo', demo: 'hud', caption: 'HUD in Act 2: area boss, permanent bonus, next destination, times and level (red when below the area level).' },
      { t: 'goto', label: 'Open the Campaign', route: '/campanha' },
    ],
  },
  {
    id: 'regex',
    group: 'tabs',
    icon: 'search',
    title: 'Regex',
    intro: 'The Regex tool makes it easy to search for gear and modifiers inside the game. It is especially useful during the campaign, when you need to find better weapons, gear with resistances or boots with movement speed at vendors.',
    blocks: [
      {
        t: 'p',
        text: 'You do not need to understand Regex to use the tool. Just pick what you are looking for and Guia do Exilado builds the search for you.',
      },
      {
        t: 'p',
        text: 'To use a search, copy the generated Regex, open the vendor or the stash in the game and press [[k:Ctrl+F]] followed by [[k:Ctrl+V]]. The character counter helps you stay within the game limit of 250 characters.',
      },
      { t: 'h', text: 'Vendor' },
      { t: 'p', text: 'The tool is split into three sections:' },
      {
        t: 'list',
        items: [
          '**Create**: build your own searches by picking the gear and modifiers you want to find. You can copy, save or add the search to your favorites.',
          '**Library**: ready-made searches that make the campaign easier, such as boots with movement speed and key modifiers for each weapon type. You can also adjust them to fit your build.',
          '**Saved**: all the searches you created or saved. Here you can edit, copy, delete or add a search to the quick menu ([[hk:regexMenu]]). You can also import and export your searches.',
        ],
      },
      { t: 'h', text: 'Tablets, Relics and Item bases' },
      {
        t: 'p',
        text: 'Besides campaign gear, you can also create searches made for Tablets, Relics and item bases.',
      },
      {
        t: 'p',
        text: 'Pick the item type, the rarity and the modifiers you want to find. These searches are useful both to organize your stash and to spot interesting items for your farming or crafting strategy.',
      },
      { t: 'h', text: 'Quick menu' },
      {
        t: 'p',
        text: 'To make things easier during the campaign, Guia do Exilado has a quick menu that gives you your favorite searches without leaving the game.',
      },
      {
        t: 'p',
        text: 'With the vendor or the stash open, press [[hk:regexMenu]]. The menu shows up next to the mouse cursor, and you can pick a search with the mouse, with the arrow keys and Enter or with the numbers 1 to 9.',
      },
      { t: 'p', text: 'When you pick a search, the app fills in the game search box for you.' },
      { t: 'demo', demo: 'f6', caption: 'Favorite searches for a Crossbow campaign.' },
      {
        t: 'tip',
        text: '**Tip:** you can change how the quick menu works in **Settings → Regex and maps**, including which searches show up, closing the menu automatically and pasting the Regex into the game.',
      },
      { t: 'goto', label: 'Open Regex', route: '/regex' },
    ],
  },
  {
    id: 'mapas',
    group: 'tabs',
    icon: 'target',
    title: 'Maps',
    intro: 'The Maps tool helps you decide which Waystones are worth running and which ones are better to skip, based on your build. It is inside the Regex tab.',
    blocks: [
      {
        t: 'p',
        text: 'You mark once the modifiers that hurt your build and the ones you are looking for, and Guia do Exilado uses those choices to build your stash and trade searches.',
      },
      { t: 'h', text: 'Profile' },
      { t: 'p', text: 'The profile has two parts:' },
      {
        t: 'list',
        items: [
          '**Avoid modifiers**: give 1 to 3 skulls to the modifiers that hurt your build. The more skulls, the more dangerous the modifier.',
          '**Look for modifiers**: give 1 to 3 stars to the modifiers you want to find, such as item quantity, rarity or monster pack size. If you want, set a minimum value.',
        ],
      },
      { t: 'p', text: 'You can create several profiles, for example one for each build or for each farming strategy.' },
      { t: 'h', text: 'RegEx and Trade' },
      {
        t: 'p',
        text: 'With the profile ready, the **RegEx** tab builds a stash search that hides dangerous Waystones and highlights the ones with what you are looking for. The **Trade** tab uses the same choices to look for Waystones on the trade site, with league, tier, price and corruption filters.',
      },
      { t: 'h', text: 'History' },
      {
        t: 'p',
        text: 'Guia do Exilado keeps track of every map you run. Pick a map from the list to see its layout, its boss and how your runs went: how many times you ran it, the average time, the best time and how many runs had a death.',
      },
      { t: 'h', text: 'Waystone panel' },
      {
        t: 'p',
        text: 'In the game, hover over a Waystone and press [[hk:omnikey]]. A panel shows the map numbers and a rating (Good, Low, Medium or High risk), with the dangerous and wanted modifiers at the top.',
      },
      { t: 'goto', label: 'Open Regex → Maps', route: '/regex?type=maps' },
    ],
  },
  {
    id: 'filtro',
    group: 'tabs',
    icon: 'layers',
    title: 'Loot filter',
    intro: 'The Filter tool lets you adjust the loot filter you already use, such as NeverSink or one made on FilterBlade. You can hide what does not matter and give more highlight to what matters for your build.',
    blocks: [
      {
        t: 'p',
        text: 'The big advantage is that your changes are never lost: when the original filter gets an update, you apply the new version with one click and everything you changed is still there.',
      },
      { t: 'h', text: 'How to use it' },
      {
        t: 'steps',
        items: [
          'Follow a filter on the website and select it in the game options. As soon as the game downloads the filter, it shows up in the tool.',
          'Browse the categories in the side menu. To hide a whole tier, just uncheck the box next to it.',
          'To change how an item is highlighted, open the tier and drag the item to another tier. You can also use the right mouse button.',
          'Click **Apply in game**. In the game, the filter shows up with the name **GuiaDoExilado**.',
        ],
      },
      { t: 'demo', demo: 'filter', caption: 'Changes to the "Zahduk campanha Crossbow" filter, with two currencies moved to another tier.' },
      { t: 'h', text: 'Undo changes' },
      {
        t: 'p',
        text: 'All your changes are gathered in **Your changes**. You can undo them one by one or go back to the original filter whenever you want.',
      },
      { t: 'h', text: 'When the filter updates' },
      {
        t: 'list',
        items: [
          'A dot shows up on the Filter tab to let you know there is a new version. Click **Apply in game** to use it with your changes.',
          'If you want to check right away, **Get update** looks for the latest version of the filter.',
          'If a change no longer makes sense in the new version, it is marked in **Your changes** so you can review it.',
        ],
      },
      { t: 'tip', text: '**Tip:** the original filter on the website stays the same. Your changes are kept only in Guia do Exilado.' },
      { t: 'goto', label: 'Open the Filter', route: '/filtro' },
    ],
  },
  {
    id: 'upgrader',
    group: 'tabs',
    icon: 'swords',
    title: 'Upgrader',
    intro: 'The Upgrader shows whether an item is better for your build before you buy or equip it. It is great for not spending currency on something that would end up making your character weaker.',
    blocks: [
      {
        t: 'p',
        text: 'To work, it uses Path of Building 2 installed on your computer. You only need to import your build once.',
      },
      { t: 'h', text: 'How to use it' },
      {
        t: 'steps',
        items: [
          'Install Path of Building 2. Guia do Exilado finds it on its own; if it does not, point to the folder in **Settings → Integrations**.',
          'In **My builds**, import your build from the Path of Building file, from the build code or from a pobb.in link. Before that, select your main damage skill in Path of Building.',
          'In the game, hover over an item and press [[hk:pobCompare]]. A card shows a score and what gets better or worse.',
        ],
      },
      { t: 'demo', demo: 'upgrader', caption: 'Card for a bow with the "Pathfinder ice shot" build.' },
      { t: 'p', text: 'Inside the app, the tool has two more sections:' },
      {
        t: 'list',
        items: [
          '**Compare item**: shows the full comparison, line by line, between the new item and the one you are using.',
          '**Find upgrades**: looks on the trade site for items that improve your build and shows the score of each one.',
        ],
      },
      { t: 'h', text: 'Reading the score' },
      {
        t: 'p',
        text: 'A score of **50** means the item is the same as the one you are already using. Above 50 it is better; below, it is worse. If the item drops a resistance below the cap or you lack mana, level or attributes to use it, the card warns you, even with a high score.',
      },
      { t: 'tip', text: '**Tip:** the Upgrader build is the same as the **My build** tab. In the top bar you can switch builds (the new one becomes your build) and choose whether to rate the item for **Map** or **Boss**.' },
      { t: 'goto', label: 'Open the Upgrader', route: '/upgrader' },
    ],
  },
  {
    id: 'preco',
    group: 'game',
    icon: 'diamond',
    title: 'Price check',
    intro: 'The price check shows how much an item is worth without you having to leave the game. It looks up the official trade site and brings the listings closest to your item.',
    blocks: [
      {
        t: 'p',
        text: 'Hover over the item and press one of the keys below. The price window opens next to your inventory or stash, without covering the item, and you keep playing normally.',
      },
      {
        t: 'keys',
        rows: [
          { hk: 'priceCheck', text: 'Opens the price window, which closes on its own when you move the mouse away. Hold Ctrl to keep it open.' },
          { hk: 'priceLocked', text: 'Opens the price window and it stays on screen until you press Esc or click outside.' },
        ],
      },
      { t: 'h', text: 'What the window shows' },
      {
        t: 'list',
        items: [
          '**Estimated value**: for rare items, a price range based on the cheapest similar listings.',
          '**Listings**: price, item level, seller and how long the item has been listed. The eye icon shows the listed item.',
          '**Whisper**: sends the ready-made message to the seller with one click.',
          '**Currency**: current poe.ninja price, value of the whole stack and price per unit.',
        ],
      },
      { t: 'h', text: 'Adjusting the search' },
      {
        t: 'p',
        text: 'Each modifier can be checked or unchecked, with a minimum and maximum value. Use **Exact** to look for items with the same values as yours or **Broad** to see slightly weaker items. You can also switch the league at the top of the window.',
      },
      { t: 'h', text: 'Trade account' },
      {
        t: 'p',
        text: 'Connecting your trade account is optional, but it makes the searches and the Upgrader more complete. To do it, go to **Settings → Price check → Sign in** and log in on the official page. Guia do Exilado never sees your password.',
      },
      {
        t: 'tip',
        kind: 'warn',
        text: '**Tip:** if you see "Wait" with a few seconds, that is the trade site search limit. Wait for the time shown and try again.',
      },
    ],
  },
  {
    id: 'paineis',
    group: 'game',
    icon: 'window',
    title: 'In-game panels',
    intro: 'The panels show up on top of the game when you press a key. They give you information right away, without opening websites or leaving your run.',
    blocks: [
      { t: 'h', text: 'Item information' },
      {
        t: 'p',
        text: 'Hover over an item and press [[hk:omnikey]]. The panel you get depends on the item:',
      },
      {
        t: 'list',
        items: [
          '**Gear and other items**: shortcuts to the Wiki, PoE2DB and Craft of Exile. With a build in the Upgrader, there is also a button to look for an upgrade.',
          '**Waystones**: the map rating, explained in the Maps section.',
          '**Gems**: the gem groups of your build, at the stage of your level. Use [[hk:gemSetPrev]] and [[hk:gemSetNext]] to switch groups and click a gem to search for it in the game.',
          '**Emotions (Liquid Ire and the others)**: the amount goes straight to the Instill tool.',
        ],
      },
      { t: 'h', text: 'Other panels' },
      {
        t: 'keys',
        rows: [
          { hk: 'zoneLayouts', text: 'Shows the layouts of the current area. Pick the one that matches your minimap.' },
          { hk: 'passiveTree', text: 'Shows your build tree on top of the game tree. Green is a new point, white stays and red goes away.' },
          { hk: 'stashPrices', text: 'Hold it with a special stash tab open, such as Currency or Essences, to see the price of each item.' },
          { hk: 'runeshape', text: 'Shows the possible rune rewards, with the price of each one.' },
        ],
      },
      { t: 'h', text: 'Move, pin and close' },
      {
        t: 'list',
        items: [
          'You can drag the cards and the tree wherever you like and pin them with the pin button.',
          'Opening a new panel closes the previous one, unless it is pinned.',
          'A tap on [[k:ESC]] closes the open panel.',
        ],
      },
      {
        t: 'tip',
        text: '**Tip:** in **Settings → General & interface** you can turn each panel on or off and change its size, position and look.',
      },
    ],
  },
  {
    id: 'economia',
    group: 'tabs',
    icon: 'coins',
    title: 'Economy',
    intro: 'The Economy tab shows poe.ninja prices inside the app, split by category. It is useful to know what is worth selling and to follow the league market.',
    blocks: [
      {
        t: 'list',
        items: [
          '**Categories**: the left menu has Currency, Fragments, Runes, Essences, Gems, Delirium and more. The star saves an item to your **Favorites**.',
          '**Highlights**: the top shows the items in the spotlight right now, along with the league choice.',
          '**Change**: each item shows its current value, a small chart and how much the price changed in the last 7 days.',
          '**Converter**: converts values between currencies, for example how many Exalted Orbs a Divine Orb is worth.',
        ],
      },
      { t: 'tip', text: '**Tip:** the search looks through every category at once.' },
      { t: 'goto', label: 'Open the Economy', route: '/economia' },
    ],
  },
  {
    id: 'guias',
    group: 'tabs',
    icon: 'book',
    title: 'Guides and Builds',
    intro: 'In the Guides tab you find short texts to read inside the app, in the Builds tab, a library of builds from content creators, and in the My build tab, your build.',
    blocks: [
      { t: 'h', text: 'Guides' },
      {
        t: 'p',
        text: 'Guides are split by topic (Campaign, Endgame, Farm, Crafting and Economy) and by level (beginner, intermediate and advanced). You can keep the ones you want in **Favorites** or **Read later**, and the **History** shows what you have already read.',
      },
      { t: 'h', text: 'Builds' },
      {
        t: 'p',
        text: 'Pick the class, whether the build is for league start or endgame and the guide language. In **View build** you find the summary, the playstyle, the difficulty and the creator links, such as the written guide, video and Path of Building.',
      },
      { t: 'h', text: 'Follow a build' },
      {
        t: 'p',
        text: 'Click **Follow** on a library build, or paste a Path of Building code or a link (pobb.in, poe.ninja, Maxroll, Mobalytics) in the **My build** tab. The app splits the build into the stages the creator set and shows the gems, items, tree and notes of each one. In game, [[hk:followBuild]] shows the stage of your level. A build from a poe.ninja character has an **Update** button: when the build changes there, one click brings the new version.',
      },
      {
        t: 'tip',
        text: '**One build:** your build is the same one the Upgrader, the gems and the tree ([[hk:passiveTree]]) use. If it has no Path of Building (Maxroll and most of Mobalytics), the Upgrader has no build.',
      },
      { t: 'goto', label: 'Open the Guides', route: '/guias' },
      { t: 'goto', label: 'Open My build', route: '/minha-build' },
    ],
  },
  {
    id: 'ferramentas',
    group: 'tabs',
    icon: 'sliders',
    title: 'Tools',
    intro: 'The Tools tab brings together smaller features that help with everyday play. Each one has its own item in the side menu.',
    blocks: [
      { t: 'h', text: 'Macros' },
      {
        t: 'p',
        text: 'Macros send chat commands without you having to type. Press [[hk:hideout]] to go straight to your hideout or [[hk:macroMenu]] to open a menu with your commands, such as /exit, /dnd and /played. Pick one with the mouse or with the numbers 1 to 9.',
      },
      { t: 'demo', demo: 'macros', caption: 'Macro menu with the saved chat commands.' },
      { t: 'h', text: 'Craft simulator' },
      {
        t: 'p',
        text: 'Try currency, essences and omens on a base without spending anything in the game. The **Modifier pool** shows what can roll and the chance of each modifier.',
      },
      { t: 'h', text: 'Instill' },
      {
        t: 'p',
        text: 'Shows which passives you can make with your emotions. Type how many you have or hover over a stack in the game and press [[hk:omnikey]]. Then click a passive to search for it in the game.',
      },
      { t: 'h', text: 'Alarms, Notes and Trades' },
      {
        t: 'list',
        items: [
          '**Alarms**: create a timer or pick a time. The alert plays a sound and shows up on top of the game.',
          '**Notes**: a notebook with templates and a goal list. You can pin a note on top of the game.',
          '**Trades**: works out the ratio between currencies and keeps a log of your purchases and sales.',
        ],
      },
      { t: 'goto', label: 'Open the Tools', route: '/ferramentas' },
    ],
  },
  {
    id: 'configuracoes',
    group: 'more',
    icon: 'gear',
    title: 'Settings',
    intro: 'Settings are under the gear button at the top of the window. If you do not know where an option is, use the search at the top of the menu.',
    blocks: [
      {
        t: 'list',
        items: [
          '**General & interface**: languages, window size, opening with ESC and the options for each in-game panel.',
          '**Integrations**: character, game and Path of Building 2.',
          '**Hotkeys**: every key. The app warns you when another program already uses the same key.',
          '**Campaign**: how the guide and the timer work.',
          '**Regex and maps**: quick menu options and the active map profile.',
          '**Price check**: price check options and your trade account.',
          '**Streaming (OBS)**: a link to show the Guide on your stream.',
          '**Version**: installed version and update button.',
        ],
      },
      {
        t: 'tip',
        text: '**Tip:** **Interface scale** changes the size of the main window, and **General overlay size** changes every in-game panel at once.',
      },
      { t: 'goto', label: 'Open Settings', route: '/configuracoes' },
    ],
  },
  {
    id: 'problemas',
    group: 'more',
    icon: 'info',
    title: 'Common problems',
    intro: 'If something is not working, check the most common situations below and how to fix each one.',
    blocks: [
      {
        t: 'faq',
        items: [
          {
            q: 'The hotkeys do nothing',
            a: 'The hotkeys only work with the game open on screen. If a red **!** shows at the top of the app, the game is running as administrator: open the game normally or open the Guide as administrator too. If another program uses the same key, change it in **Settings → Hotkeys**.',
          },
          { q: 'The panels do not show on top of the game', a: 'Set the game to **windowed** or **borderless fullscreen**. In regular fullscreen, Windows does not let anything show on top.' },
          {
            q: 'The footer does not show "Following your game"',
            a: 'Go to **Settings → Integrations** and pick the Client.txt file, which is in the logs folder inside the game folder.',
          },
          {
            q: 'The campaign guide does not move forward',
            a: 'The guide moves forward when you enter the destination area. Enter an area further ahead so it can catch up, or use **Next step**.',
          },
          { q: 'Regex searches find nothing', a: 'Check that the **game language** in Settings is the same one you use in Path of Exile 2.' },
          { q: 'The Upgrader does not find Path of Building 2', a: 'Point to the Path of Building 2 folder in **Settings → Integrations**.' },
          {
            q: 'The game freezes with the app open',
            a: 'Turn on **Turn off hardware acceleration** in **Settings → General & interface** and restart the app.',
          },
          {
            q: 'Windows warns about an "unrecognized app"',
            a: 'This warning is common with independent programs. Click **More info** and then **Run anyway**.',
          },
        ],
      },
      { t: 'h', text: 'Safety' },
      {
        t: 'p',
        text: 'Guia do Exilado follows the GGG rules for third-party tools. Each key does at most one action in the game, and the app does not read the screen or the game memory.',
      },
      { t: 'h', text: 'Support' },
      {
        t: 'p',
        text: 'Questions, bugs and suggestions are handled on Discord. For a bug, send the debug.log file along with it, found in %APPDATA%\\guia-do-exilado.',
      },
      { t: 'support' },
    ],
  },
];
