const telaInicial = document.getElementById("tela-inicial");
const btnEntrar = document.getElementById("btn-entrar");
const telaCarregamento = document.getElementById("tela-carregamento");
const porcentagemLoading = document.getElementById("porcentagem-loading");
const barraLoadingInterna = document.getElementById("barra-loading-interna");
const statusLoading = document.getElementById("status-loading");

const canvas = document.getElementById("hacker-canvas");
const scanlines = document.getElementById("scanlines");
const conteudoHacker = document.getElementById("conteudo-hacker");
const camadaAvisosFlutuantes = document.getElementById("camada-avisos-flutuantes");
const telaCaveiraGigante = document.getElementById("tela-caveira-gigante");
const ctx = canvas ? canvas.getContext("2d") : null;

const CARACTERES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*<>[]{}010101";
const tamanhoFonte = 15;

let largura = 0;
let altura = 0;
let colunas = 0;
let gotas = [];
let particulasRapidas = [];
let hackerAtivo = false;
let animacaoFrameId = null;

let timeoutAvisos = null;
let intervaloAvisos = null;
let intervaloLogs = null;
let intervaloContagem = null;

// Áudio de alerta alto (médios + grave encorpado) via Web Audio API
let audioCtx = null;
let intervaloAlertaAudio = null;

function prepararAudioContexto() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    if (!audioCtx) {
        audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

function tocarPulsoAlertaAlto() {
    const ctxAudio = prepararAudioContexto();
    if (!ctxAudio || ctxAudio.state !== "running") return;

    const agora = ctxAudio.currentTime;
    const duracao = 0.42;

    // Ganho mestre bem alto (próximo do limite sem clipar demais)
    const ganhoMestre = ctxAudio.createGain();
    ganhoMestre.gain.setValueAtTime(0.001, agora);
    ganhoMestre.gain.linearRampToValueAtTime(0.95, agora + 0.02);
    ganhoMestre.gain.setValueAtTime(0.95, agora + duracao - 0.08);
    ganhoMestre.gain.exponentialRampToValueAtTime(0.001, agora + duracao);
    ganhoMestre.connect(ctxAudio.destination);

    // Filtro passa-baixa amplo para manter médios presentes e cortar agudos estridentes
    const filtro = ctxAudio.createBiquadFilter();
    filtro.type = "lowpass";
    filtro.frequency.setValueAtTime(1650, agora);
    filtro.Q.setValueAtTime(1.4, agora);
    filtro.connect(ganhoMestre);

    // Camada 1: Som médio de alerta (varredura rápida entre 680Hz e 920Hz)
    const oscMedio = ctxAudio.createOscillator();
    oscMedio.type = "sawtooth";
    oscMedio.frequency.setValueAtTime(680, agora);
    oscMedio.frequency.linearRampToValueAtTime(920, agora + duracao * 0.55);
    oscMedio.frequency.linearRampToValueAtTime(710, agora + duracao);

    const ganhoMedio = ctxAudio.createGain();
    ganhoMedio.gain.setValueAtTime(0.68, agora);
    oscMedio.connect(ganhoMedio);
    ganhoMedio.connect(filtro);

    // Camada 2: Corpo médio-grave (340Hz) para dar peso ao alerta
    const oscMedioGrave = ctxAudio.createOscillator();
    oscMedioGrave.type = "triangle";
    oscMedioGrave.frequency.setValueAtTime(340, agora);
    oscMedioGrave.frequency.linearRampToValueAtTime(420, agora + duracao * 0.5);
    oscMedioGrave.frequency.linearRampToValueAtTime(330, agora + duracao);

    const ganhoMedioGrave = ctxAudio.createGain();
    ganhoMedioGrave.gain.setValueAtTime(0.55, agora);
    oscMedioGrave.connect(ganhoMedioGrave);
    ganhoMedioGrave.connect(filtro);

    // Camada 3: Grave presente (82Hz -> 62Hz) para impacto
    const oscGrave = ctxAudio.createOscillator();
    oscGrave.type = "sine";
    oscGrave.frequency.setValueAtTime(84, agora);
    oscGrave.frequency.exponentialRampToValueAtTime(58, agora + duracao);

    const ganhoGrave = ctxAudio.createGain();
    ganhoGrave.gain.setValueAtTime(0.85, agora);
    oscGrave.connect(ganhoGrave);
    ganhoGrave.connect(ganhoMestre);

    oscMedio.start(agora);
    oscMedioGrave.start(agora);
    oscGrave.start(agora);

    oscMedio.stop(agora + duracao + 0.02);
    oscMedioGrave.stop(agora + duracao + 0.02);
    oscGrave.stop(agora + duracao + 0.02);
}

function iniciarAudioAlertaHacker() {
    pararAudioAlertaHacker();
    tocarPulsoAlertaAlto();
    intervaloAlertaAudio = setInterval(tocarPulsoAlertaAlto, 540);
}

function pararAudioAlertaHacker() {
    if (intervaloAlertaAudio) {
        clearInterval(intervaloAlertaAudio);
        intervaloAlertaAudio = null;
    }
}

function criarParticulaRapida() {
    return {
        x: Math.random() * largura,
        y: Math.random() * altura,
        char: CARACTERES.charAt(Math.floor(Math.random() * CARACTERES.length)),
        tamanho: Math.floor(Math.random() * 14) + 11,
        vida: Math.floor(Math.random() * 8) + 3,
        cor: Math.random() > 0.35 ? "#00ff41" : "#b8ffc7"
    };
}

function configurarCanvas() {
    if (!canvas || !ctx) return;
    largura = canvas.width = window.innerWidth;
    altura = canvas.height = window.innerHeight;
    colunas = Math.max(1, Math.floor(largura / tamanhoFonte));
    gotas = Array.from({ length: colunas }, () => Math.random() * -50);

    const quantidade = Math.min(210, Math.floor((largura * altura) / 7800));
    particulasRapidas = Array.from({ length: Math.max(20, quantidade) }, criarParticulaRapida);
}

window.addEventListener("resize", () => {
    if (hackerAtivo) {
        configurarCanvas();
    }
});

function desenharFundoHacker() {
    if (!hackerAtivo || !ctx) return;

    ctx.fillStyle = "rgba(1, 5, 2, 0.17)";
    ctx.fillRect(0, 0, largura, altura);

    ctx.font = `${tamanhoFonte}px "Share Tech Mono", monospace`;
    for (let i = 0; i < gotas.length; i++) {
        const texto = CARACTERES.charAt(Math.floor(Math.random() * CARACTERES.length));
        const x = i * tamanhoFonte;
        const y = gotas[i] * tamanhoFonte;

        ctx.fillStyle = Math.random() > 0.92 ? "#c8ffd4" : "#00ff41";
        ctx.fillText(texto, x, y);

        if (y > altura && Math.random() > 0.96) {
            gotas[i] = 0;
        }
        gotas[i] += 1.3;
    }

    for (let c = 0; c < 2; c++) {
        for (let i = 0; i < particulasRapidas.length; i++) {
            const p = particulasRapidas[i];
            p.char = CARACTERES.charAt(Math.floor(Math.random() * CARACTERES.length));
            ctx.font = `bold ${p.tamanho}px "Share Tech Mono", monospace`;
            ctx.fillStyle = p.cor;
            ctx.fillText(p.char, p.x, p.y);

            p.vida--;
            if (p.vida <= 0) {
                particulasRapidas[i] = criarParticulaRapida();
            }
        }
    }

    animacaoFrameId = requestAnimationFrame(desenharFundoHacker);
}

function iniciarCarregamentoLento() {
    let progresso = 0;
    const etapas = [
        { limite: 20, texto: "Iniciando protocolo de conexão..." },
        { limite: 45, texto: "Verificando credenciais do dispositivo..." },
        { limite: 70, texto: "Sincronizando pacotes criptografados..." },
        { limite: 90, texto: "Abrindo canal privado de dados..." },
        { limite: 100, texto: "Concluído. Liberando tela..." }
    ];

    if (porcentagemLoading) porcentagemLoading.textContent = "0%";
    if (barraLoadingInterna) barraLoadingInterna.style.width = "0%";

    const intervalo = setInterval(() => {
        progresso += 1;
        if (progresso > 100) progresso = 100;

        if (porcentagemLoading) porcentagemLoading.textContent = `${progresso}%`;
        if (barraLoadingInterna) barraLoadingInterna.style.width = `${progresso}%`;

        const etapa = etapas.find((e) => progresso <= e.limite);
        if (etapa && statusLoading) {
            statusLoading.textContent = etapa.texto;
        }

        if (progresso >= 100) {
            clearInterval(intervalo);
            setTimeout(() => {
                if (telaCarregamento) telaCarregamento.classList.add("sair");
                setTimeout(() => {
                    if (telaCarregamento) telaCarregamento.classList.add("escondido");
                    ativarTelaAssustadora();
                }, 550);
            }, 450);
        }
    }, 105);
}

function iniciarAvisosPiscandoApos4Segundos() {
    if (!camadaAvisosFlutuantes) return;

    const mensagensAlerta = [
        "⚠ ALERTA: CONTROLE REMOTO ATIVO",
        "☠ INVASÃO DETECTADA NO DISPOSITIVO",
        "⚠ CÂMERA E ÁUDIO MONITORADOS",
        "☠ ARQUIVOS SENDO COPIADOS...",
        "⚠ FIREWALL DESATIVADO À FORÇA",
        "☠ RASTREAMENTO ATIVO EM ANDAMENTO",
        "⚠ ACESSO NÃO AUTORIZADO DETECTADO",
        "☠ DADOS CRIPTOGRAFADOS PELO INVASOR"
    ];

    timeoutAvisos = setTimeout(() => {
        camadaAvisosFlutuantes.classList.remove("escondido");
        camadaAvisosFlutuantes.innerHTML = "";

        const criarAviso = () => {
            const aviso = document.createElement("div");
            const usarVerde = Math.random() > 0.55;
            aviso.className = `aviso-flutuante-alerta${usarVerde ? " verde" : ""}`;
            aviso.textContent = mensagensAlerta[Math.floor(Math.random() * mensagensAlerta.length)];

            const topPct = 6 + Math.random() * 82;
            const leftPct = 4 + Math.random() * 74;
            aviso.style.top = `${topPct}%`;
            aviso.style.left = `${leftPct}%`;
            aviso.style.animationDuration = `${(0.28 + Math.random() * 0.45).toFixed(2)}s`;

            camadaAvisosFlutuantes.appendChild(aviso);

            setTimeout(() => {
                aviso.remove();
            }, 3400);
        };

        for (let k = 0; k < 7; k++) {
            setTimeout(criarAviso, k * 140);
        }

        intervaloAvisos = setInterval(() => {
            if (camadaAvisosFlutuantes.children.length < 14) {
                criarAviso();
            }
        }, 750);
    }, 4000);
}

function mostrarApenasCaveiraGigante() {
    clearTimeout(timeoutAvisos);
    clearInterval(intervaloAvisos);
    clearInterval(intervaloLogs);

    if (conteudoHacker) conteudoHacker.classList.add("escondido");
    if (camadaAvisosFlutuantes) {
        camadaAvisosFlutuantes.innerHTML = "";
        camadaAvisosFlutuantes.classList.add("escondido");
    }
    if (telaCaveiraGigante) {
        telaCaveiraGigante.classList.remove("escondido");
    }
    document.title = "☠";
}

function ativarTelaAssustadora() {
    document.body.classList.remove("modo-normal");
    document.body.classList.add("modo-hacker");
    document.title = "⚠ ALERTA DE INVASÃO ⚠";

    if (telaCaveiraGigante) telaCaveiraGigante.classList.add("escondido");
    if (canvas) canvas.classList.remove("escondido");
    if (scanlines) scanlines.classList.remove("escondido");
    if (conteudoHacker) conteudoHacker.classList.remove("escondido");

    iniciarAudioAlertaHacker();

    hackerAtivo = true;
    configurarCanvas();
    if (animacaoFrameId) cancelAnimationFrame(animacaoFrameId);
    animacaoFrameId = requestAnimationFrame(desenharFundoHacker);

    const infoDispositivo = document.getElementById("info-dispositivo");
    if (infoDispositivo) {
        infoDispositivo.textContent = "PC OU CELULAR (DISPOSITIVO CONECTADO)";
    }

    const aviso = "> ACESSO REMOTO CONCLUÍDO. TODOS OS DADOS DO DISPOSITIVO ESTÃO SENDO TRANSFERIDOS...";
    const destino = document.getElementById("texto-digitado");
    if (destino) {
        destino.textContent = "";
        let i = 0;
        const timerTexto = setInterval(() => {
            destino.textContent += aviso.charAt(i);
            i++;
            if (i >= aviso.length) clearInterval(timerTexto);
        }, 32);
    }

    const logInvasao = document.getElementById("log-invasao");
    const progressoExtracao = document.getElementById("progresso-extracao");
    const linhasInvasao = [
        "[!] Conectando ao servidor remoto 45.182.91.10...",
        "[!] Lendo galeria de fotos, arquivos e mensagens...",
        "[!] Capturando localização em tempo real...",
        "[!] Copiando senhas salvas e sessões ativas...",
        "[!] Enviando pacote criptografado para host externo..."
    ];

    if (logInvasao) logInvasao.innerHTML = "";
    let idxLinha = 0;
    let pctExtracao = 14;
    clearInterval(intervaloLogs);
    intervaloLogs = setInterval(() => {
        if (logInvasao && idxLinha < linhasInvasao.length) {
            const p = document.createElement("div");
            p.textContent = linhasInvasao[idxLinha];
            logInvasao.appendChild(p);
            idxLinha++;
        }
        if (pctExtracao < 100) {
            pctExtracao += Math.floor(Math.random() * 14) + 8;
            if (pctExtracao > 100) pctExtracao = 100;
            if (progressoExtracao) progressoExtracao.textContent = `${pctExtracao}% CONCLUÍDO`;
        }
        if (idxLinha >= linhasInvasao.length && pctExtracao >= 100) {
            clearInterval(intervaloLogs);
        }
    }, 1100);

    let segundos = 10;
    const contadorEl = document.getElementById("contador-regressivo");
    if (contadorEl) contadorEl.textContent = "00:10";
    clearInterval(intervaloContagem);
    intervaloContagem = setInterval(() => {
        segundos--;
        if (segundos <= 0) {
            clearInterval(intervaloContagem);
            mostrarApenasCaveiraGigante();
            return;
        }
        const segFormatado = segundos < 10 ? `0${segundos}` : segundos;
        if (contadorEl) contadorEl.textContent = `00:${segFormatado}`;
    }, 1000);

    iniciarAvisosPiscandoApos4Segundos();
}

if (btnEntrar) {
    btnEntrar.addEventListener("click", () => {
        prepararAudioContexto();
        if (telaInicial) telaInicial.classList.add("escondido");
        if (telaCarregamento) {
            telaCarregamento.classList.remove("sair");
            telaCarregamento.classList.remove("escondido");
        }
        document.title = "Carregando...";
        iniciarCarregamentoLento();
    });
}