# Every reply of the version 2 pilot and of runner again

Written by `node replies.mjs`. What the causes mean, and what follows from them, is in the [README](README.md#why-smolcade-needs-more-replies).

## v2-pilot

| Attempt | Reply | What it did | Read | Wrote | Cause |
| --- | --- | --- | --- | --- | --- |
| barrage-phaser-01 (not correct) | 1 | write main.js, write tests.js, check, test (failed) | 12,277 | 55,052 | Writing the game |
|  | 2 | write tests.js, test | 67,914 | 976 | A wrong test by the agent: expected the last test's game to go on |
|  | 3 | says it is done | 69,078 | 528 | The closing message |
| barrage-phaser-02 | 1 | write main.js, write tests.js, check | 12,277 | 56,247 | Writing the game |
|  | 2 | test (failed) | 68,813 | 195 | Tests run apart from the first check |
|  | 3 | edit tests.js, test | 69,362 | 1,222 | A wrong test by the agent: expected a wrong value |
|  | 4 | sim | 70,812 | 270 | A second look, though all had passed |
|  | 5 | says it is done | 72,045 | 555 | The closing message |
| barrage-phaser-03 | 1 | write main.js, write tests.js, check, test | 12,277 | 51,830 | Writing the game |
|  | 2 | sim | 64,518 | 259 | A second look, though all had passed |
|  | 3 | says it is done | 66,532 | 577 | The closing message |
| barrage-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check | 8,015 | 52,268 | Writing the game |
|  | 2 | test | 60,594 | 204 | Tests run apart from the first check |
|  | 3 | sim | 60,914 | 337 | A second look, though all had passed |
|  | 4 | sim | 64,090 | 969 | A second look, though all had passed |
|  | 5 | edit tests.lua, test, check | 67,552 | 908 | One more test, or all run again, though all had passed |
|  | 6 | says it is done | 68,860 | 353 | The closing message |
| barrage-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check (failed) | 8,015 | 54,200 | Writing the game |
|  | 2 | edit main.lua, edit main.lua, check | 62,402 | 648 | An error from the engine |
|  | 3 | test | 63,325 | 137 | Tests run apart from the first check |
|  | 4 | sim | 63,565 | 313 | A second look, though all had passed |
|  | 5 | says it is done | 68,707 | 753 | The closing message |
| barrage-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test | 8,015 | 56,437 | Writing the game |
|  | 2 | sim | 64,864 | 398 | A second look, though all had passed |
|  | 3 | edit tests.lua, test, check | 68,111 | 1,589 | One more test, or all run again, though all had passed |
|  | 4 | says it is done | 70,061 | 367 | The closing message |
| bubbles-phaser-01 | 1 | write main.js, write tests.js, check, test | 11,994 | 44,491 | Writing the game |
|  | 2 | says it is done | 57,124 | 620 | The closing message |
| bubbles-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,994 | 52,786 | Writing the game |
|  | 2 | sim | 65,529 | 338 | A second look, though all had passed |
|  | 3 | says it is done | 67,797 | 539 | The closing message |
| bubbles-phaser-03 (not correct) | 1 | write main.js, write tests.js, check, test | 11,994 | 53,242 | Writing the game |
|  | 2 | sim | 66,013 | 288 | A second look, though all had passed |
|  | 3 | says it is done | 67,693 | 347 | The closing message |
| bubbles-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,732 | 55,966 | Writing the game |
|  | 2 | sim | 64,259 | 353 | A second look, though all had passed |
|  | 3 | says it is done | 65,792 | 545 | The closing message |
| bubbles-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,732 | 49,494 | Writing the game |
|  | 2 | sim | 57,778 | 1,809 | A second look, though all had passed |
|  | 3 | says it is done | 64,041 | 1,009 | The closing message |
| bubbles-smolcade-03 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check | 7,732 | 51,037 | Writing the game |
|  | 2 | test (failed) | 59,192 | 211 | Tests run apart from the first check |
|  | 3 | edit tests.lua, test | 59,722 | 278 | A wrong test by the agent: expected a wrong value |
|  | 4 | says it is done | 60,163 | 649 | The closing message |
| cavern-phaser-01 (not correct) | 1 | cut off | 12,139 | 64,000 | Writing the game |
| cavern-phaser-02 (not correct) | 1 | cut off | 12,139 | 64,000 | Writing the game |
| cavern-phaser-03 (not correct) | 1 | cut off | 12,139 | 64,000 | Writing the game |
| cavern-smolcade-01 (not correct) | 1 | write game.json | 7,877 | 64,000 | Writing the game |
| cavern-smolcade-02 (not correct) | 1 | cut off | 7,877 | 64,000 | Writing the game |
| cavern-smolcade-03 (not correct) | 1 | write game.json | 7,877 | 64,000 | Writing the game |
| depths-phaser-01 | 1 | write main.js, write tests.js, check, test | 11,715 | 50,245 | Writing the game |
|  | 2 | says it is done | 62,870 | 624 | The closing message |
| depths-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,715 | 55,536 | Writing the game |
|  | 2 | sim | 68,170 | 1,095 | A second look, though all had passed |
|  | 3 | sim | 71,409 | 1,147 | A second look, though all had passed |
|  | 4 | says it is done | 73,535 | 447 | The closing message |
| depths-phaser-03 (not correct) | 1 | write main.js, write tests.js, check | 11,715 | 51,591 | Writing the game |
|  | 2 | test (failed) | 64,105 | 52 | Tests run apart from the first check |
|  | 3 | edit tests.js, test | 64,586 | 521 | A wrong test by the agent: expected the last test's game to go on |
|  | 4 | sim | 65,281 | 302 | A second look, though all had passed |
|  | 5 | says it is done | 67,217 | 458 | The closing message |
| depths-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check | 7,453 | 46,330 | Writing the game |
|  | 2 | test (failed), sim | 54,732 | 456 | Tests run apart from the first check |
|  | 3 | edit tests.lua, test | 58,279 | 836 | A wrong test by the agent: miscounted the characters of a text |
|  | 4 | says it is done | 59,268 | 623 | The closing message |
| depths-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,453 | 59,739 | Writing the game |
|  | 2 | edit tests.lua, test | 68,584 | 492 | A wrong test by the agent: counted from 0, but Lua's lists start at 1 |
|  | 3 | sim | 69,247 | 786 | A second look, though all had passed |
|  | 4 | says it is done | 74,620 | 3,191 | The closing message |
| depths-smolcade-03 | 1 | write game.json, write main.lua, check | 7,453 | 48,369 | Writing the game |
|  | 2 | write tests.lua, test (failed) | 56,735 | 1,320 | Tests run apart from the first check |
|  | 3 | write tests.lua, test (failed) | 58,882 | 1,522 | A wrong test by the agent: counted from 0, but Lua's lists start at 1 |
|  | 4 | write tests.lua, test | 61,264 | 1,615 | A wrong test by the agent: miscounted the characters of a text |
|  | 5 | sim | 63,070 | 326 | A second look, though all had passed |
|  | 6 | says it is done | 67,912 | 563 | The closing message |
| digger-phaser-01 | 1 | write main.js, write tests.js, check, test | 11,528 | 58,724 | Writing the game |
|  | 2 | sim | 71,586 | 248 | A second look, though all had passed |
|  | 3 | edit tests.js, test, check | 75,958 | 891 | One more test, or all run again, though all had passed |
|  | 4 | says it is done | 78,175 | 345 | The closing message |
| digger-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,528 | 57,025 | Writing the game |
|  | 2 | says it is done | 69,920 | 509 | The closing message |
| digger-phaser-03 | 1 | write main.js, write tests.js, check, test | 11,528 | 57,586 | Writing the game |
|  | 2 | sim | 70,476 | 252 | A second look, though all had passed |
|  | 3 | says it is done | 73,542 | 3,367 | The closing message |
| digger-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,266 | 47,598 | Writing the game |
|  | 2 | edit tests.lua, test | 56,177 | 1,265 | The text picture was hard to read |
|  | 3 | sim | 57,619 | 374 | A second look, though all had passed |
|  | 4 | says it is done | 63,042 | 795 | The closing message |
| digger-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,266 | 46,849 | Writing the game |
|  | 2 | edit tests.lua, test, sim | 55,864 | 752 | A wrong test by the agent: expected a wrong value |
|  | 3 | says it is done | 59,660 | 1,478 | The closing message |
| digger-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check | 7,266 | 55,837 | Writing the game |
|  | 2 | test (failed), sim | 63,826 | 705 | Tests run apart from the first check |
|  | 3 | edit tests.lua, edit tests.lua, test (failed) | 68,153 | 4,549 | A wrong test by the agent: counted from 0, but Lua's lists start at 1 |
|  | 4 | edit tests.lua, test | 73,392 | 461 | A wrong test by the agent: counted from 0, but Lua's lists start at 1 |
|  | 5 | sim | 74,067 | 325 | A second look, though all had passed |
|  | 6 | edit tests.lua, test | 79,063 | 3,017 | One more test, or all run again, though all had passed |
|  | 7 | says it is done | 82,311 | 696 | The closing message |
| garden-phaser-01 | 1 | write main.js, write tests.js, check, test | 11,594 | 44,996 | Writing the game |
|  | 2 | says it is done | 57,575 | 603 | The closing message |
| garden-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,594 | 49,427 | Writing the game |
|  | 2 | says it is done | 61,967 | 324 | The closing message |
| garden-phaser-03 | 1 | write main.js, write tests.js, check | 11,594 | 58,916 | Writing the game |
|  | 2 | test | 71,305 | 52 | Tests run apart from the first check |
|  | 3 | says it is done | 71,588 | 444 | The closing message |
| garden-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,332 | 37,652 | Writing the game |
|  | 2 | says it is done | 45,872 | 652 | The closing message |
| garden-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,332 | 41,288 | Writing the game |
|  | 2 | sim | 49,493 | 237 | A second look, though all had passed |
|  | 3 | says it is done | 50,928 | 585 | The closing message |
| garden-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,332 | 40,991 | Writing the game |
|  | 2 | says it is done | 49,218 | 333 | The closing message |
| kitchen-phaser-01 | 1 | write main.js, check | 11,548 | 39,229 | Writing the game |
|  | 2 | write tests.js, test (failed) | 51,976 | 12,453 | Tests run apart from the first check |
|  | 3 | edit tests.js, edit tests.js, edit tests.js, test | 64,965 | 2,526 | A wrong test by the agent: expected a wrong value |
|  | 4 | check | 67,811 | 399 | One more test, or all run again, though all had passed |
|  | 5 | says it is done | 69,343 | 413 | The closing message |
| kitchen-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,548 | 55,341 | Writing the game |
|  | 2 | says it is done | 68,287 | 624 | The closing message |
| kitchen-phaser-03 | 1 | write main.js, write tests.js, check, test | 11,548 | 43,464 | Writing the game |
|  | 2 | says it is done | 56,150 | 470 | The closing message |
| kitchen-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,286 | 40,007 | Writing the game |
|  | 2 | write tests.lua, test | 48,751 | 1,520 | A wrong test by the agent: two touches or presses without letting go |
|  | 3 | sim | 50,458 | 203 | A second look, though all had passed |
|  | 4 | says it is done | 55,100 | 644 | The closing message |
| kitchen-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,286 | 54,361 | Writing the game |
|  | 2 | edit tests.lua, test | 62,793 | 1,371 | A wrong test by the agent: expected a wrong value |
|  | 3 | sim | 64,351 | 224 | A second look, though all had passed |
|  | 4 | says it is done | 67,313 | 522 | The closing message |
| kitchen-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,286 | 41,265 | Writing the game |
|  | 2 | says it is done | 49,606 | 701 | The closing message |
| missiles-phaser-01 (not correct) | 1 | write main.js, write tests.js, check, test (failed) | 11,812 | 40,875 | Writing the game |
|  | 2 | edit tests.js, test (failed) | 53,296 | 331 | A wrong test by the agent: expected the last test's game to go on |
|  | 3 | edit tests.js, test | 53,964 | 288 | A wrong test by the agent: expected the last test's game to go on |
|  | 4 | check | 54,422 | 52 | One more test, or all run again, though all had passed |
|  | 5 | says it is done | 54,678 | 601 | The closing message |
| missiles-phaser-02 (not correct) | 1 | write main.js, write tests.js, check, test | 11,812 | 43,546 | Writing the game |
|  | 2 | sim | 55,775 | 262 | A second look, though all had passed |
|  | 3 | says it is done | 57,139 | 451 | The closing message |
| missiles-phaser-03 | 1 | write main.js, write tests.js, check, test | 11,812 | 48,749 | Writing the game |
|  | 2 | sim | 61,023 | 369 | A second look, though all had passed |
|  | 3 | says it is done | 63,392 | 561 | The closing message |
| missiles-smolcade-01 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,550 | 48,884 | Writing the game |
|  | 2 | sim | 56,876 | 266 | A second look, though all had passed |
|  | 3 | says it is done | 58,890 | 874 | The closing message |
| missiles-smolcade-02 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check (failed) | 7,550 | 51,110 | Writing the game |
|  | 2 | edit main.lua, edit main.lua, check | 58,845 | 566 | An error from the engine |
|  | 3 | test | 59,701 | 52 | Tests run apart from the first check |
|  | 4 | sim | 59,837 | 382 | A second look, though all had passed |
|  | 5 | edit tests.lua, test | 62,829 | 2,050 | One more test, or all run again, though all had passed |
|  | 6 | check | 65,053 | 52 | One more test, or all run again, though all had passed |
|  | 7 | says it is done | 65,290 | 405 | The closing message |
| missiles-smolcade-03 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check (failed), test (failed) | 7,550 | 44,497 | Writing the game |
|  | 2 | edit main.lua, check, test | 52,276 | 567 | An error from the engine |
|  | 3 | sim | 53,197 | 346 | A second look, though all had passed |
|  | 4 | says it is done | 55,254 | 712 | The closing message |
| rally-phaser-01 | 1 | write main.js, write tests.js, check, test | 12,034 | 59,319 | Writing the game |
|  | 2 | says it is done | 72,005 | 617 | The closing message |
| rally-phaser-02 | 1 | write main.js, write tests.js, check, test | 12,034 | 55,961 | Writing the game |
|  | 2 | sim | 68,627 | 402 | A second look, though all had passed |
|  | 3 | says it is done | 70,107 | 928 | The closing message |
| rally-phaser-03 | 1 | write main.js, write tests.js, check, test | 12,034 | 60,722 | Writing the game |
|  | 2 | sim | 73,426 | 941 | A second look, though all had passed |
|  | 3 | says it is done | 76,161 | 3,020 | The closing message |
| rally-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,772 | 56,542 | Writing the game |
|  | 2 | sim | 65,008 | 191 | A second look, though all had passed |
|  | 3 | says it is done | 68,807 | 785 | The closing message |
| rally-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check | 7,772 | 56,189 | Writing the game |
|  | 2 | test (failed) | 64,498 | 248 | Tests run apart from the first check |
|  | 3 | edit tests.lua, test (failed), sim | 64,998 | 718 | A wrong test by the agent: expected a wrong value |
|  | 4 | edit tests.lua, edit main.lua, test | 70,318 | 1,946 | A wrong test by the agent: expected a wrong value |
|  | 5 | sim | 72,464 | 362 | A second look, though all had passed |
|  | 6 | edit tests.lua, test (failed) | 77,401 | 1,237 | One more test, or all run again, though all had passed |
|  | 7 | sim | 78,975 | 811 | A second look, though all had passed |
|  | 8 | edit tests.lua, test, check | 84,354 | 3,603 | A wrong test by the agent: expected a wrong value |
|  | 9 | says it is done | 88,561 | 700 | The closing message |
| rally-smolcade-03 (not correct) | 1 | write game.json, write main.lua | 7,772 | 64,000 | Writing the game |
| rocks-phaser-01 | 1 | write main.js, write tests.js, check, test (failed) | 12,663 | 46,289 | Writing the game |
|  | 2 | edit tests.js, test | 59,636 | 689 | A wrong test by the agent: expected a wrong value |
|  | 3 | says it is done | 60,524 | 415 | The closing message |
| rocks-phaser-02 | 1 | write main.js, write tests.js, check, test | 12,663 | 52,746 | Writing the game |
|  | 2 | sim | 66,035 | 236 | A second look, though all had passed |
|  | 3 | says it is done | 67,802 | 497 | The closing message |
| rocks-phaser-03 | 1 | write main.js, write tests.js, check, test | 12,663 | 48,026 | Writing the game |
|  | 2 | says it is done | 61,182 | 581 | The closing message |
| rocks-smolcade-01 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 8,401 | 55,350 | Writing the game |
|  | 2 | edit tests.lua, test | 64,421 | 554 | A wrong test by the agent: expected a wrong value |
|  | 3 | sim (failed) | 65,141 | 215 | A second look, though all had passed |
|  | 4 | sim | 65,379 | 124 | A wrong call of a tool |
|  | 5 | says it is done | 65,961 | 487 | The closing message |
| rocks-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check | 8,401 | 49,495 | Writing the game |
|  | 2 | test | 59,120 | 131 | Tests run apart from the first check |
|  | 3 | sim | 59,361 | 292 | A second look, though all had passed |
|  | 4 | says it is done | 59,968 | 385 | The closing message |
| rocks-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check | 8,401 | 55,103 | Writing the game |
|  | 2 | test, sim | 63,863 | 553 | Tests run apart from the first check |
|  | 3 | sim | 66,304 | 604 | A second look, though all had passed |
|  | 4 | says it is done | 68,719 | 504 | The closing message |
| runner-phaser-01 (not correct) | 1 | write main.js, write tests.js, check, test (failed) | 11,642 | 35,153 | Writing the game |
|  | 2 | edit tests.js, test | 47,592 | 942 | A wrong test by the agent: expected a wrong value |
|  | 3 | says it is done | 48,715 | 415 | The closing message |
| runner-phaser-02 (not correct) | 1 | write main.js, write tests.js, check, test | 11,642 | 38,849 | Writing the game |
|  | 2 | says it is done | 51,077 | 768 | The closing message |
| runner-phaser-03 (not correct) | 1 | write main.js, write tests.js, check, test | 11,642 | 49,327 | Writing the game |
|  | 2 | says it is done | 61,595 | 820 | The closing message |
| runner-smolcade-01 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,380 | 46,125 | Writing the game |
|  | 2 | edit tests.lua, edit tests.lua, test | 54,432 | 1,009 | A wrong test by the agent: expected a wrong value |
|  | 3 | sim | 55,645 | 214 | A second look, though all had passed |
|  | 4 | says it is done | 56,355 | 417 | The closing message |
| runner-smolcade-02 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,380 | 51,388 | Writing the game |
|  | 2 | says it is done | 59,263 | 547 | The closing message |
| runner-smolcade-03 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,380 | 45,333 | Writing the game |
|  | 2 | edit tests.lua, test | 53,417 | 332 | A wrong test by the agent: expected a wrong value |
|  | 3 | says it is done | 53,932 | 485 | The closing message |
| siege-phaser-01 | 1 | write main.js, write tests.js, check, test (failed) | 11,744 | 45,893 | Writing the game |
|  | 2 | edit main.js, test | 58,570 | 2,148 | A wrong test by the agent: two touches or presses without letting go |
|  | 3 | check | 60,926 | 52 | One more test, or all run again, though all had passed |
|  | 4 | says it is done | 61,308 | 448 | The closing message |
| siege-phaser-02 (not correct) | 1 | write main.js, write tests.js, check | 11,744 | 45,481 | Writing the game |
|  | 2 | edit tests.js, test (failed) | 57,660 | 350 | Tests run apart from the first check |
|  | 3 | edit tests.js, edit tests.js, test | 58,598 | 676 | A wrong test by the agent: expected the last test's game to go on |
|  | 4 | sim | 59,529 | 345 | A second look, though all had passed |
|  | 5 | says it is done | 61,732 | 466 | The closing message |
| siege-phaser-03 | 1 | write main.js, write tests.js, check | 11,744 | 42,633 | Writing the game |
|  | 2 | test (failed) | 54,815 | 93 | Tests run apart from the first check |
|  | 3 | write tests.js, test | 55,471 | 2,012 | A wrong test by the agent: expected the last test's game to go on |
|  | 4 | says it is done | 57,751 | 351 | The closing message |
| siege-smolcade-01 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,482 | 53,127 | Writing the game |
|  | 2 | sim | 61,226 | 489 | A second look, though all had passed |
|  | 3 | says it is done | 65,201 | 379 | The closing message |
| siege-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,482 | 58,492 | Writing the game |
|  | 2 | says it is done | 66,719 | 413 | The closing message |
| siege-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,482 | 50,347 | Writing the game |
|  | 2 | edit tests.lua, test | 58,657 | 487 | A wrong test by the agent: expected a wrong value |
|  | 3 | sim | 59,327 | 180 | A second look, though all had passed |
|  | 4 | says it is done | 61,674 | 411 | The closing message |
| sparks-phaser-01 | 1 | write main.js, write tests.js, check, test (failed) | 11,192 | 33,094 | Writing the game |
|  | 2 | edit tests.js, test | 45,029 | 939 | A wrong test by the agent: expected the last test's game to go on |
|  | 3 | sim | 46,144 | 316 | A second look, though all had passed |
|  | 4 | says it is done | 47,330 | 283 | The closing message |
| sparks-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,192 | 33,758 | Writing the game |
|  | 2 | sim | 45,424 | 261 | A second look, though all had passed |
|  | 3 | says it is done | 46,504 | 356 | The closing message |
| sparks-phaser-03 | 1 | write main.js, write tests.js, check, test | 11,192 | 31,574 | Writing the game |
|  | 2 | says it is done | 43,253 | 624 | The closing message |
| sparks-smolcade-01 (not correct) | 1 | write game.json, write main.lua, write tests.lua, check, test | 6,930 | 32,377 | Writing the game |
|  | 2 | sim | 39,806 | 203 | A second look, though all had passed |
|  | 3 | says it is done | 42,343 | 535 | The closing message |
| sparks-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 6,930 | 34,328 | Writing the game |
|  | 2 | edit tests.lua, edit tests.lua, test | 42,452 | 572 | A wrong test by the agent: miscounted the characters of a text |
|  | 3 | says it is done | 43,230 | 383 | The closing message |
| sparks-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test | 6,930 | 36,065 | Writing the game |
|  | 2 | sim | 43,464 | 241 | A second look, though all had passed |
|  | 3 | says it is done | 45,403 | 500 | The closing message |
| swarm-phaser-01 | 1 | write main.js, write tests.js, check, test | 11,660 | 28,784 | Writing the game |
|  | 2 | says it is done | 40,836 | 359 | The closing message |
| swarm-phaser-02 | 1 | write main.js, write tests.js, check | 11,660 | 35,266 | Writing the game |
|  | 2 | test (failed) | 47,197 | 91 | Tests run apart from the first check |
|  | 3 | edit tests.js, edit tests.js, test | 47,711 | 601 | A wrong test by the agent: expected the last test's game to go on |
|  | 4 | says it is done | 48,539 | 569 | The closing message |
| swarm-phaser-03 | 1 | write main.js, write tests.js, check, test | 11,660 | 35,377 | Writing the game |
|  | 2 | says it is done | 47,461 | 508 | The closing message |
| swarm-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,398 | 37,060 | Writing the game |
|  | 2 | sim | 44,902 | 928 | A second look, though all had passed |
|  | 3 | says it is done | 47,737 | 1,938 | The closing message |
| swarm-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,398 | 37,366 | Writing the game |
|  | 2 | edit tests.lua, test | 45,330 | 756 | A wrong test by the agent: expected a wrong value |
|  | 3 | sim | 46,262 | 192 | A second look, though all had passed |
|  | 4 | says it is done | 48,659 | 460 | The closing message |
| swarm-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,398 | 37,715 | Writing the game |
|  | 2 | sim | 45,537 | 241 | A second look, though all had passed |
|  | 3 | says it is done | 49,262 | 470 | The closing message |

## v2-runner-again

| Attempt | Reply | What it did | Read | Wrote | Cause |
| --- | --- | --- | --- | --- | --- |
| runner-phaser-01 | 1 | write main.js, write tests.js, check, test | 11,645 | 32,454 | Writing the game |
|  | 2 | edit tests.js, test | 44,665 | 1,088 | One more test, or all run again, though all had passed |
|  | 3 | says it is done | 45,888 | 249 | The closing message |
| runner-phaser-02 | 1 | write main.js, write tests.js, check, test | 11,645 | 39,608 | Writing the game |
|  | 2 | says it is done | 51,841 | 525 | The closing message |
| runner-phaser-03 | 1 | write main.js, write tests.js, check, test | 11,645 | 34,088 | Writing the game |
|  | 2 | says it is done | 46,299 | 538 | The closing message |
| runner-smolcade-01 | 1 | write game.json, write main.lua, write tests.lua, check, test (failed) | 7,383 | 33,505 | Writing the game |
|  | 2 | edit tests.lua, test | 41,565 | 414 | A wrong test by the agent: expected a wrong value |
|  | 3 | sim | 42,145 | 239 | A second look, though all had passed |
|  | 4 | says it is done | 43,113 | 330 | The closing message |
| runner-smolcade-02 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,383 | 41,764 | Writing the game |
|  | 2 | says it is done | 49,686 | 407 | The closing message |
| runner-smolcade-03 | 1 | write game.json, write main.lua, write tests.lua, check, test | 7,383 | 40,810 | Writing the game |
|  | 2 | says it is done | 48,765 | 607 | The closing message |
