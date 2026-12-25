# Roadmapa

<!-- Stan projektu i to, co dalej. Po polsku (`CLAUDE.md`). Do kolejki trafia tylko praca, którą ktoś naprawdę weźmie;
zrobiona pozycja znika. Historia wersji jest w `CHANGELOG.md`, a powody decyzji w `decisions.md`. -->

## Gdzie jesteśmy

Wersja 5.4.0 dla Claude Code i lokalnego Codexa (aplikacja ChatGPT na Windows).
[Zmiany według wersji](../CHANGELOG.md)

## Kolejka

1. KamReimagined, dopiero po instalacji 5.2.0 (wcześniej projekt straciłby zabezpieczenia). Ustalone z właścicielem
   2026-12-22:
   - z kontraktu usunąć: model w każdym wywołaniu, `context-budget:`, kończenie pracy po budżecie, pliki szczegółów, opis
     przyczyny błędu, zakaz odpytywania, mierzenie rozmiaru zadań (`read/write`, kolumna Rozmiar, podwajanie dla Opusa);
     mapowanie zostaje tylko dla zadań o niejasnym zakresie;
   - w `CLAUDE.md` zostawić z zasad komentarzy tylko własne projektu: powód w kategoriach gry, „the player”, stan
     deterministyczny, scout rule; wyrównać listę polskich dokumentów z `docs/documents.md`;
   - w `docs/documents.md` zostawić ze startu i końca sesji tylko kroki własne projektu, a warunek pisania notatki
     zastąpić domyślnym z silnika; pułapkę `SavesMP` przenieść z `handoff.md` do dokumentacji narzędzi;
   - uzupełnić indeks ADR-ów według obszarów; dodać wskaźnik `AGENTS.md`;
   - w `docs/recon/` usunąć notatki zamkniętych tematów, do których nic nie linkuje; najpierw lista dla właściciela.
2. Po kilku sesjach na modelach 5.6: porównać je z 5.5. Punkt odniesienia z 15 sesji KamReimagined (15–21.12.2026):
   zwroty `partial` 23 ze 183, subagenci z odrzuconym raportem 59 ze 179.

## Pomysły

- Hook przycinający duże wyniki narzędzi, jeśli wrócą długie listy w kontekście orkiestratora.
- Jeden log błędów dla wyjątków, które hooki dziś połykają.

## Znane problemy

- Wariant dla Codexa jest sprawdzony testami i buildem, ale nie w samej aplikacji ChatGPT.
