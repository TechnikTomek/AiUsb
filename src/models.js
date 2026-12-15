// Catalog of local AI models (GGUF, Q4_K_M) downloadable to the USB stick.
// `file` is the expected filename; the app re-checks it against the Hugging Face API
// and falls back to any *Q4_K_M.gguf in the repo if the name changed.
module.exports = [
  { id: 'qwen3-4b',   family: 'Qwen',    name: 'Qwen3 4B',        repo: 'Qwen/Qwen3-4B-GGUF',                         file: 'Qwen3-4B-Q4_K_M.gguf',                        size: 2.50, ram: 8,  desc: 'Szybki i bystry, myśli przed odpowiedzią', tag: 'Polecany' },
  { id: 'qwen3-8b',   family: 'Qwen',    name: 'Qwen3 8B',        repo: 'Qwen/Qwen3-8B-GGUF',                         file: 'Qwen3-8B-Q4_K_M.gguf',                        size: 5.03, ram: 16, desc: 'Mocniejszy Qwen do trudniejszych zadań' },
  { id: 'qwen25-1.5b',family: 'Qwen',    name: 'Qwen2.5 1.5B',    repo: 'Qwen/Qwen2.5-1.5B-Instruct-GGUF',            file: 'qwen2.5-1.5b-instruct-q4_k_m.gguf',           size: 1.12, ram: 4,  desc: 'Malutki, działa nawet na słabym laptopie' },
  { id: 'gemma3-1b',  family: 'Gemma',   name: 'Gemma 3 1B',      repo: 'ggml-org/gemma-3-1b-it-GGUF',                file: 'gemma-3-1b-it-Q4_K_M.gguf',                   size: 0.81, ram: 4,  desc: 'Najlżejszy model Google' },
  { id: 'gemma3-4b',  family: 'Gemma',   name: 'Gemma 3 4B',      repo: 'ggml-org/gemma-3-4b-it-GGUF',                file: 'gemma-3-4b-it-Q4_K_M.gguf',                   size: 2.49, ram: 8,  desc: 'Świetny po polsku, uniwersalny', tag: 'Polecany' },
  { id: 'gemma3-12b', family: 'Gemma',   name: 'Gemma 3 12B',     repo: 'ggml-org/gemma-3-12b-it-GGUF',               file: 'gemma-3-12b-it-Q4_K_M.gguf',                  size: 7.30, ram: 16, desc: 'Duża Gemma — jakość blisko chmury' },
  { id: 'llama32-3b', family: 'Llama',   name: 'Llama 3.2 3B',    repo: 'bartowski/Llama-3.2-3B-Instruct-GGUF',       file: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',           size: 2.02, ram: 8,  desc: 'Model Meta, lekki i szybki' },
  { id: 'phi4-mini',  family: 'Phi',     name: 'Phi-4 mini',      repo: 'bartowski/microsoft_Phi-4-mini-instruct-GGUF', file: 'microsoft_Phi-4-mini-instruct-Q4_K_M.gguf', size: 2.49, ram: 8,  desc: 'Microsoft — dobry w matmie i kodzie' },
  { id: 'mistral-7b', family: 'Mistral', name: 'Mistral 7B v0.3', repo: 'bartowski/Mistral-7B-Instruct-v0.3-GGUF',    file: 'Mistral-7B-Instruct-v0.3-Q4_K_M.gguf',        size: 4.37, ram: 16, desc: 'Klasyk z Francji' },
  { id: 'bielik-11b', family: 'Bielik',  name: 'Bielik 11B v2.3', repo: 'speakleash/Bielik-11B-v2.3-Instruct-GGUF',   file: 'Bielik-11B-v2.3-Instruct.Q4_K_M.gguf',        size: 6.72, ram: 16, desc: 'Polski model od SpeakLeash 🇵🇱' },
];
