
-- A simulated player for matches.mjs, which adds this file to the end of main.lua.
-- It plays by touch only: it presses the screen and never calls the rules. It looks
-- at the map as a person would, and does one thing every PLAYER_GAP ticks.
-- matches.mjs sets PLAYER_GAP, PLAYER_WAVE (soldiers before an attack) and PLAYER_LOOKS
-- (whether it compares the armies before it attacks or retreats).
-- In half the matches it picks its charter at random, else as the rival does. What
-- matches.mjs counts goes to `state.record`.
do
  local touch_x, touch_y
  local gestures, rest = {}, 0
  local attacking = false
  local next_balance = 0
  local looked, acted = 0, 0 -- how often it looked for something to do, and found it
  local real_update = update
  input.pointer = function() return touch_x, touch_y end

  -- Held for 3 ticks, then let go for 2.
  local function tap(x, y)
    for i = 1, 5 do gestures[#gestures + 1] = i <= 3 and { x, y } or {} end
  end
  local function press_button(i) tap((i - 1) * Screen.BUTTON_W + Screen.BUTTON_W / 2, Screen.BUTTON_Y + Screen.BUTTON_H / 2) end
  local HOUSE, BARRACKS, FARM, CHARTER = 1, 2, 3, 6 -- on the page for building
  local ARMY, RETREAT, PAGE, SHIP = 7, 8, 9, 10

  local function turn_to_page(page)
    if state.page ~= page then press_button(PAGE) end
  end

  local function put_up(button, kind, town)
    local column, row = Rival.find_place(kind, town)
    if not column then return false end
    local size = BUILDINGS[kind].size * CELL / 2
    turn_to_page("build")
    press_button(button)
    tap((column - 1) * CELL + size, TOP + (row - 1) * CELL + size)
    return true
  end

  local function decide()
    local side, town = state.sides[PLAYER], town_of(PLAYER)
    local count, settlers, soldiers = Rival.count_people(PLAYER)
    local people, room = population(PLAYER)

    local threat
    for _, unit in ipairs(state.units) do
      if unit.team == RIVAL and not threat then
        for _, building in ipairs(state.buildings) do
          if building.team == PLAYER and distance_between(unit, building) < 110 then threat = unit end
        end
      end
    end
    local fighting = false
    for _, unit in ipairs(soldiers) do fighting = fighting or unit.foe ~= nil end
    if threat and #soldiers > 0 and not fighting and not attacking then
      press_button(ARMY)
      tap(threat.x, threat.y)
      return
    end
    if side.offer then
      press_button(SHIP)
      local choice = 1
      for i = 2, 3 do
        local card = CARDS[side.offer[i]]
        if card.units and people + #card.units <= room then choice = i end
      end
      press_button(choice * 2)
      return
    end
    local barracks, unfinished = {}, nil
    for _, building in ipairs(state.buildings) do
      if building.team == PLAYER then
        if building.kind == "barracks" then barracks[#barracks + 1] = building end
        if not building.done then unfinished = building end
      end
    end
    for _, settler in ipairs(settlers) do
      if settler.order == "idle" then
        local want = #barracks == 0 and { food = 5, wood = 4, gold = 1 } or { food = 5, wood = 2.5, gold = 3.5 }
        local working = { food = 0, wood = 0, gold = 0 }
        for _, other in ipairs(settlers) do
          if other ~= settler and other.job then working[other.job] = working[other.job] + 1 end
        end
        local best, best_need
        for _, good in ipairs(GOODS) do
          local node = find_source(settler, good, town.x, town.y)
          local need = want[good] / (working[good] + 1)
          if node and (not best or need > best_need) then best, best_need = node, need end
        end
        if best then
          tap(settler.x, settler.y)
          tap(best.x, best.y)
          return
        end
      end
    end
    local picker, farm = Rival.far_picker(settlers, town)
    if picker then
      tap(picker.x, picker.y)
      tap(farm.x, farm.y)
      return
    end
    local saving = Rival.saves_for_charter(side, count, soldiers)
    if saving and #town.queue == 0 and can_pay(side, TOWNSHIP.cost) then
      local charter = Rival.choose_charter(PLAYER, soldiers)
      if state.record.at_random then charter = CHARTER_ORDER[random(2)] end
      turn_to_page("build")
      press_button(CHARTER)
      press_button(charter == CHARTER_ORDER[1] and 2 or 4)
      return
    end
    -- Moves a settler from what there is plenty of to what is short.
    if count.settler > 5 and state.tick >= next_balance then
      local stock = side.stock
      local rich, poor
      for _, good in ipairs(GOODS) do
        local worked = nearest(settlers, town.x, town.y, function(u) return u.job == good and u.order == "gather" end)
        if worked and (not rich or stock[good] > stock[rich]) then rich = good end
        if not poor or stock[good] < stock[poor] then poor = good end
      end
      local node = nearest(state.nodes, town.x, town.y, function(n) return n.kind == poor end)
      local settler = nearest(settlers, town.x, town.y, function(u) return u.job == rich and u.order == "gather" end)
      if #barracks > 0 and rich and node and settler and stock[poor] < 100 and stock[rich] > stock[poor] + 150 then
        next_balance = state.tick + 10 * SECOND
        tap(settler.x, settler.y)
        tap(node.x, node.y)
        return
      end
    end
    if not unfinished then
      if (#barracks == 0 and count.settler >= 7 or #barracks == 1 and state.tick > 6 * 60 * SECOND
        or #barracks < PLAYER_BARRACKS and side.stock.wood > 300)
        and can_pay(side, BUILDINGS.barracks.cost) and put_up(BARRACKS, "barracks", town) then return end
      if room - people <= 2 and room < most_people(PLAYER) and can_pay(side, BUILDINGS.house.cost)
        and put_up(HOUSE, "house", town) then return end
      if Rival.needs_farm(PLAYER, town) and can_pay(side, BUILDINGS.farm.cost) and put_up(FARM, "farm", town) then return end
    end
    if people < room and #town.queue < 2 and count.settler < 13 and not saving and not side.advancing
      and can_pay(side, UNITS.settler.cost) then
      turn_to_page("train")
      press_button(1)
      return
    end
    for _, building in ipairs(barracks) do
      if building.done and #building.queue < 2 and people < room and (not saving or threat) then
        local enemy = Rival.count_people(RIVAL)
        local most, kind = 0, "pikeman"
        for _, other in ipairs(SOLDIERS) do
          if enemy[other] > most then most, kind = enemy[other], Rival.COUNTER[other] end
        end
        for i, other in ipairs(UNIT_ORDER) do
          if other == kind and can_pay(side, UNITS[kind].cost) then turn_to_page("train") press_button(i) return end
        end
        for i, other in ipairs(UNIT_ORDER) do
          -- Rather another kind than nothing, once there is plenty.
          if i > 1 and side.stock.food > 200 and can_pay(side, UNITS[other].cost) then turn_to_page("train") press_button(i) return end
        end
      end
    end
    local rival = Rival.count_people(RIVAL)
    local rivals = PLAYER_LOOKS and rival.musketeer + rival.pikeman + rival.cavalry or 0
    if attacking then
      if #soldiers <= max(PLAYER_WAVE * 0.35, rivals * 0.6) then
        attacking = false
        press_button(ARMY)
        press_button(RETREAT)
      elseif not fighting then
        local target = town_of(RIVAL)
        press_button(ARMY)
        tap(target.x, target.y)
      end
    elseif #soldiers >= PLAYER_WAVE and not threat then
      -- Who compares also knows that a town center is hard to take before 9:00.
      local late = state.tick > SIEGE_TIME - 30 * SECOND
      attacking = not PLAYER_LOOKS or #soldiers >= rivals * 1.5 + 2
        or late and (#soldiers > rivals + 1 or people >= most_people(PLAYER))
    end
  end

  function update()
    if #gestures == 0 then
      rest = rest - 1
      if rest <= 0 and state.phase ~= "over" then
        rest = PLAYER_GAP
        if state.phase == "title" then
          tap(320, 150)
        elseif PLAYER_GAP < 100000 then
          decide()
          looked, acted = looked + 1, acted + (#gestures > 0 and 1 or 0)
        end
      end
    end
    local gesture = table.remove(gestures, 1)
    touch_x, touch_y = nil, nil
    if gesture then touch_x, touch_y = gesture[1], gesture[2] end
    real_update()
    if state.phase == "playing" and not state.record then
      state.record = { at_random = random(2) == 1, people = {}, charter_at = {}, farms = { 0, 0 } }
    end
    for team, side in ipairs(state.record and state.sides or {}) do
      if side.charter and not state.record.charter_at[team] then state.record.charter_at[team] = state.tick end
    end
    if state.phase == "playing" and state.tick % (60 * SECOND) == 0 then
      local line, people_now = {}, {}
      for team = PLAYER, RIVAL do
        local count, settlers = Rival.count_people(team)
        local idle, side = 0, state.sides[team]
        for _, settler in ipairs(settlers) do if settler.order == "idle" then idle = idle + 1 end end
        local people, room = population(team)
        local soldiers = count.musketeer + count.pikeman + count.cavalry
        people_now[team] = { count.settler + soldiers, soldiers }
        local farms = 0
        for _, building in ipairs(state.buildings) do
          if building.team == team and building.kind == "farm" then farms = farms + 1 end
        end
        state.record.farms[team] = max(state.record.farms[team], farms)
        line[#line + 1] = string.format("%dS (%d idle) %dM %dP %dC %d/%d town %d stock %d %d %d earned %d %s %d farms", count.settler, idle, count.musketeer,
          count.pikeman, count.cavalry, people, room, floor(town_of(team).health), side.stock.food, side.stock.wood, side.stock.gold,
          worth(side.earned), side.charter or side.advancing and "advancing" or "landing", farms)
      end
      state.record.people[#state.record.people + 1] = people_now
      line[#line + 1] = "acted " .. acted .. " of " .. looked
      print(state.tick // (60 * SECOND) .. " min: " .. table.concat(line, "  |  "))
    end
  end
end
