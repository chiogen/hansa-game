# Hansa Game (Idea)

## App core
I'll let you choose the platform. I would prefer a PWA using webgl/webgpu or a rust client.

## Game features
- All mechanics should be based as close as possible to `Patricien IV`
- If i forget something from the game, you can add it to the context

### Menu
- New Game
- Load Game
- Settings
    - Keybinds the user can modify
        - Pan camera (Default: WASD)
        - Open trade menu (Defaul: T)

### Time, World and Simulation
- A new game starts in on a medieval date
- 1 day should equal 30 ingame seconds, Speed should be adjustible using a factor of 0.5, 1, 2, 4 
- Seasonal influences

### The overworld map
- The big map is the europe north/east sea area with the main trading cities
- From the big map the player can switch to the discovered cities
- On the overworld the player can navigate their own ships
- The overworld uses a bird eye perspective camera with a fixed angle to look around, using the mousewheel to zoom in and out
- When a ship is targeted and it is moving, a path to its destination is shown

### Cities
- Cities that are not in the camera's field of view should have reduced simulation updates to optimize performance
- The world contains the main trading cities of the area.
- Each city has people walking around, preferably on streets, but they can also go over grass if required
- Each city has its own reputation system
- The player needs to build up reputation to rank up and get permission to build buildings or ships

### Streets
- Either a generated street network, or give the player the ability to build streets
-Buildings can only be placed on streets, with the front of the building facing the street, or an additional margin around the building acting as a path to enter the street

### Buildings
- Each city has housing buildings
- Each city has a set of production buildings at start
- Each city has a shipyard

### Architect 
- When the player has the required permission, they can build houses, production buildings, storage facilities, and public buildings
    - Each building has its own required rank to be build
- To build a building, the player opens a building menu, picks the desired building. Compatible slots in the city will be highlighted. Moving the cursor there will show a preview of the model, and clicking will start the building process. The building process will run on a timer specified for that building. Once that timer runs out the building will be built.

### Materials
- Raw Materials (Ores, Logs, Farming goods, etc)
- Intermediate Materials
- Consumption Goods (Foods, Luxury Articles, etc)
- Construction Materials (Lumber, Nails, Bars etc)

### City Building & Development
- Construction of residential buildings, warehouses and businesses
- Different social classes within the population
- Population growth based on employment and goods availability
- Development of urban infrastructure
- Construction of public buildings
- Expansion of city walls and defensive structures
- Establishment of trading offices in other cities
- Dynamic growth of Hanseatic cities

### Politics & Reputation
- Merchant ranks and career progression
- City-specific reputation
- Political influence through wealth and public contributions
- Elections and political positions
- Becoming mayor of a city
- Becoming Alderman of the Hanseatic League
- Interaction with regional rulers
- Political and economic missions

### Ships
- The player gets with 1 ship when starting a new game
- Ships are used for trading with cities and traveling between the cities
- The player can order to build new ships in the shipyards of cities
- Ships will get damaged over time (simple % durability for now)
- Ships will require a crew to be usable
- Ships can be added to ship convoyes
- Ships can carry cargo with a limited capacity
- Ship types range from a basic cheap one to different type of ships with different strength in cargo-capacity, speed, defense, etc

### Logistics
- Each production building produces 1 or 2 goods at a certain speed
- Production buildings require workforce to produce the goods
- Production buildings require an input, either a natural resource (wood, grain, etc) or another intermediate good
- Each city has its own storage
- The player can build its own storage facilities in cities

### Trade & Economy
- The player can do manual trades
    - Buy/Sell goods between city and storage
    - Buy/Sell goods between city and ship
    - Transfer goods between storage and ship
- Dynamic economy based on supply and demand
- Fluctuating commodity prices
- City-specific production and consumption of goods
- Trading of raw materials, food and luxury goods
- Automated trade routes
- Configurable purchase and selling prices
- Warehouse management and goods distribution
- Trading offices with configurable administrators
- Economic competition with AI merchants
- Loan and credit system


### UI/HUD
- Top Left shows the current ingame date and the selector for game simulation speed
- Top Center shows some data to the current focussed city (name, population, peoples happiness), to the left a button to open the detailed city window, to the right a button to open the trading window
- Each window has a close button to the top right, an info button to the top left, and the title in the top center

### Shipyard
- The shipyard menu can be opened by clicking on its model
- The shipyard menu is split into tabs
    - Construction Order
        - User can select a type of ship which will be ordered for construction
        - A construction requires materials and will 
    - Repair
        - Offers repair works on ships in the harbor
    - Upgrade
        - Offers improvements to ships in the harbor (tbd)
    - Order List

### Core Gameplay Loop
- Purchase inexpensive goods
- Transport goods to cities with high demand
- Sell goods for profit
- Invest in ships, warehouses and production
- Automate trade routes and supply chains
- Supply cities and encourage population growth
- Increase wealth, reputation and political influence
- Expand your trading empire
- Repeat on an increasingly larger scale