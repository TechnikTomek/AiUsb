# AiUsb — Twoje AI na pendrivie

<p align="center"><img src="docs/img/icon.png" width="128"></p>

AiUsb zamienia zwykły pendrive w **przenośne, prywatne AI**. Aplikacja na **Windows i macOS**:

1. **Wybierasz pendrive** z listy (Kingston, SanDisk, Samsung, Goodram…)
2. **Wybierasz system**: Windows, macOS albo oba
3. **Wybierasz modele**: Qwen3, Gemma 3, Llama 3.2, Phi-4 mini, Mistral 7B, Bielik 11B
4. **Klik** — AiUsb formatuje pendrive do exFAT, pobiera silnik [llama.cpp](https://github.com/ggml-org/llama.cpp) i modele GGUF, wgrywa czat i launchery.

Potem wkładasz pendrive do dowolnego komputera i klikasz dwukrotnie `Start AiUsb (Windows).bat` lub `Start AiUsb (Mac).command` — otwiera się ładny czat (liquid glass) w przeglądarce. Wszystko działa offline.

![AiUsb](docs/img/darwin-app.png)
![Czat](docs/img/chat.png)

## Co ląduje na pendrivie

```
AIUSB/
├─ Start AiUsb (Windows).bat     ← dwuklik na Windows (ikona w zasobniku)
├─ Start AiUsb (Mac).command     ← dwuklik na Macu (Apple Silicon)
├─ Czytaj mnie.txt
└─ aiusb/
   ├─ engine/windows-x64/         llama-server + Vulkan (GPU) + CPU
   ├─ engine/macos-arm64/         llama-server + Metal
   ├─ models/*.gguf               wybrane modele
   └─ ui/index.html               czat
```

Silnik działa w trybie router (`llama-server --models-dir models`), więc modele przełącza się w czacie.

## Rozwój

```bash
npm install
npm start            # na Linuksie uruchamia się w trybie demo
npm run dist:mac     # .dmg + .zip (na macOS)
npm run dist:win     # instalator .exe + .zip (na Windows)
```

Strona: https://techniktomek.github.io/AiUsb/ · Pobieranie: [Releases](https://github.com/TechnikTomek/AiUsb/releases/latest)

Wydanie: wypchnij tag `v*` — GitHub Actions zbuduje paczki i opublikuje je w Releases. Strona (`docs/`) publikuje się na GitHub Pages.

## Licencje

Kod AiUsb: MIT. Silnik llama.cpp: MIT. Modele należą do ich twórców (Qwen, Google, Meta, Microsoft, Mistral AI, SpeakLeash) i są udostępniane na ich licencjach.
