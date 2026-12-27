# Roadmapa

## Cel

*Po co jest Heliotrop, w paru zdaniach. Zmienia się tylko decyzją właściciela.*

Przyjemna praca z agentem nad własnymi projektami: rozmowa ze zdolnym partnerem, jeden dokument do śledzenia, żadnych
ceremonii. Heliotrop dodaje tylko to, czego model sam nie wie albo co jest kwestią gustu właściciela.

## Stan

*Co działa dziś i czego jeszcze nie wiemy, bez historii i szczegółów. Nieaktualne zdanie się zastępuje.*

Wersja 6.0.0, tylko dla Claude Code: skille `orchestrator` i `developer`, agenci `researcher`, `implementer`
i `reviewer`. Nie była jeszcze używana w prawdziwej pracy.

## Kolejka

*Tematy, które ktoś naprawdę weźmie, po parę zdań; etapy należą do planu tematu. Zrobiony temat znika.*

1. Przenieść KamReimagined na 6.0 (kroki w `README.md`). Zanim obecny `handoff.md` zniknie, pułapka `SavesMP` ma trafić
   do dokumentacji narzędzi.

## Ustalenia

*Decyzje, które nadal obowiązują, z powodem tylko wtedy, gdy nie jest oczywisty. Odwołana decyzja znika.*

- Reguła zostaje tylko wtedy, gdy spełnia jeden z warunków:
  1. Gust: dwóch dobrych fachowców zrobiłoby to różnie, a właściciel ma swoje zdanie.
  2. Fakt: model nie może tego wiedzieć sam, np. że subagenci pracują na tych samych plikach.
  3. Zły nawyk: właściciel wielokrotnie widział, że model tak robi, np. sprawdza trzy razy albo dokłada testy
     i procedury do zmiany w jednej linii.

  Zwykłe dobre rzemiosło odpada. W razie wątpliwości: wyciąć.
- Skill `orchestrator` mieści się na jednym ekranie. Gdy jest pełny, nowa reguła zastępuje starą.
- Jednorazowa wpadka nie jest powodem do nowej reguły.
- Reguła potrzebna w jednym projekcie trafia do `CLAUDE.md` tego projektu, nie do Heliotropu.
- Zasady sekcji dokumentu stoją pod jej nagłówkiem i mówią, co do niej trafia, jak szczegółowo i kiedy znika. Bez
  limitów rozmiaru, bo zmuszają do ścinania tekstu.
- Właściciel śledzi tylko ten plik. Obok może leżeć `handover.md`, notatka dla następnej sesji. Historię trzyma git.
