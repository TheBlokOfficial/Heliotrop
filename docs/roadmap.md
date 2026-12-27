# Roadmapa

## Cel

Przyjemna praca z agentem nad własnymi projektami: rozmowa ze zdolnym partnerem, jeden dokument projektu, żadnych
ceremonii. Heliotrop dodaje tylko to, czego model sam nie wie albo co jest kwestią gustu właściciela.

## Stan

Wersja 6.0.0, tylko dla Claude Code: skille `helio` i `helio-solo`, agenci `researcher`, `implementer` i `reviewer`.
Nie była jeszcze używana w prawdziwej pracy.

## Kolejka

1. Przenieść KamReimagined na 6.0 (kroki w `README.md`). Zanim zniknie `handoff.md`, pułapka `SavesMP` ma trafić do
   dokumentacji narzędzi.

## Ustalenia

- Reguła zostaje tylko wtedy, gdy spełnia jeden z warunków:
  1. Gust: dwóch dobrych fachowców zrobiłoby to różnie, a właściciel ma swoje zdanie.
  2. Fakt: model nie może tego wiedzieć sam, np. że subagenci pracują na tych samych plikach.
  3. Zły nawyk: właściciel wielokrotnie widział, że model tak robi, np. sprawdza trzy razy albo dokłada testy
     i procedury do zmiany w jednej linii.

  Zwykłe dobre rzemiosło odpada. W razie wątpliwości: wyciąć.
- Skill `helio` mieści się na jednym ekranie. Gdy jest pełny, nowa reguła zastępuje starą.
- Jednorazowa wpadka nie jest powodem do nowej reguły.
- Reguła potrzebna w jednym projekcie trafia do `CLAUDE.md` tego projektu, nie do Heliotropu.
- Ten plik jest jedynym dokumentem projektu. Zrobione rzeczy z niego znikają, historię trzyma git.
