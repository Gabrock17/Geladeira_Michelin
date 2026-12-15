import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  Image,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const COR_PRIMARIA = '#FF3C00';

// Icones adicionados na pasta ./assets/
const ICONES = {
  logoBranca: require('./assets/logo_branca.png'),
  play: require('./assets/play.png'),
  mais: require('./assets/mais.png'),
  sair: require('./assets/sair.png'),
  salvar: require('./assets/salvar.png'),
  lupa: require('./assets/lupa.png'),
  time: require('./assets/time.png'),
  lixo: require('./assets/lixo.png'),
  usuario: require('./assets/usuário.png'),
  som: require('./assets/som.png'),
};

function IconeApp({ source, size = 18, tintColor = null, style = null }) {
  return (
    <Image
      source={source}
      style={[
        { width: size, height: size },
        tintColor ? { tintColor } : null,
        style,
      ]}
      resizeMode="contain"
    />
  );
}

// Botao com efeito visual ao pressionar
function BotaoAnimado({ onPress, style, disabled = false, children }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        style,
        pressed && !disabled && styles.botaoPressionado,
      ]}
    >
      {children}
    </Pressable>
  );
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const DICIONARIO_INGREDIENTES = {
  frango: 'chicken',
  carne: 'beef',
  bovina: 'beef',
  porco: 'pork',
  peixe: 'salmon',
  salmao: 'salmon',
  camarao: 'shrimp',
  ovo: 'egg',
  ovos: 'eggs',
  leite: 'milk',
  queijo: 'cheese',
  manteiga: 'butter',
  alho: 'garlic',
  cebola: 'onion',
  tomate: 'tomato',
  batata: 'potato',
  batatas: 'potatoes',
  arroz: 'rice',
  feijao: 'beans',
  macarrao: 'pasta',
  farinha: 'flour',
  acucar: 'sugar',
  limao: 'lemon',
  laranja: 'orange',
  banana: 'banana',
  maca: 'apple',
  chocolate: 'chocolate',
  cenoura: 'carrot',
  cogumelo: 'mushrooms',
  cogumelos: 'mushrooms',
};

function quebrarTextoEmBlocos(texto, tamanhoMax = 420) {
  if (!texto || texto.length <= tamanhoMax) return texto ? [texto] : [];
  const sentencas = texto.split(/(?<=[.!?])\s+/);
  const blocos = [];
  let atual = '';

  for (const frase of sentencas) {
    if ((atual + ' ' + frase).trim().length <= tamanhoMax) {
      atual = (atual + ' ' + frase).trim();
    } else {
      if (atual) blocos.push(atual);
      if (frase.length > tamanhoMax) {
        for (let i = 0; i < frase.length; i += tamanhoMax) {
          blocos.push(frase.slice(i, i + tamanhoMax));
        }
        atual = '';
      } else {
        atual = frase;
      }
    }
  }
  if (atual) blocos.push(atual);
  return blocos;
}

export default function App() {
  // --- Estados de Abertura e Autenticacao ---
  const [estaCarregandoSplash, setEstaCarregandoSplash] = useState(true);
  const [usuarioLogado, setUsuarioLogado] = useState(null);
  const [modoCadastro, setModoCadastro] = useState(false);
  const [usuarioInput, setUsuarioInput] = useState('');
  const [senhaInput, setSenhaInput] = useState('');

  // --- Estados de Edicao da Conta (UPDATE no Supabase) ---
  const [editandoConta, setEditandoConta] = useState(false);
  const [novoUsuarioInput, setNovoUsuarioInput] = useState('');
  const [novaSenhaInput, setNovaSenhaInput] = useState('');
  const [salvandoConta, setSalvandoConta] = useState(false);

  // --- Navegacao da Tela Principal ('buscar' | 'salvas' | 'conta') ---
  const [abaAtiva, setAbaAtiva] = useState('buscar');

  // --- Busca de Ingredientes e Receitas (TheMealDB) ---
  const [ingredienteAtual, setIngredienteAtual] = useState('');
  const [listaIngredientes, setListaIngredientes] = useState([]);
  const [receitasEncontradas, setReceitasEncontradas] = useState([]);
  const [buscandoReceitas, setBuscandoReceitas] = useState(false);
  const [statusBusca, setStatusBusca] = useState('');

  // --- Receita Selecionada, Traducao, Voz e Timer ---
  const [receitaSelecionada, setReceitaSelecionada] = useState(null);
  const [veioDeSalvas, setVeioDeSalvas] = useState(false);
  const [carregandoDetalhes, setCarregandoDetalhes] = useState(false);
  const [traduzindoReceita, setTraduzindoReceita] = useState(false);
  const [falando, setFalando] = useState(false);

  const [minutosTimer, setMinutosTimer] = useState('10');
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [timerRodando, setTimerRodando] = useState(false);

  // --- Receitas Salvas no Supabase ---
  const [receitasSalvas, setReceitasSalvas] = useState([]);
  const [carregandoSalvas, setCarregandoSalvas] = useState(false);

  // 1. Splash inicial + permissao de notificacao + biometria
  useEffect(() => {
    async function iniciarApp() {
      try {
        await Notifications.requestPermissionsAsync();
      } catch (e) {
        console.log('Permissao notificacao:', e);
      }

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const usuarioSalvo = await AsyncStorage.getItem('@usuario_salvo');
      if (usuarioSalvo) {
        setUsuarioInput(usuarioSalvo);
        await verificarBiometriaAutomatica(false);
      }

      setEstaCarregandoSplash(false);
    }
    iniciarApp();
  }, []);

  // 2. Contagem regressiva do Timer de Cozinha
  useEffect(() => {
    if (!timerRodando) return;

    if (segundosRestantes <= 0) {
      setTimerRodando(false);
      dispararAlertaTimerFinalizado();
      return;
    }

    const intervalo = setInterval(() => {
      setSegundosRestantes((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(intervalo);
  }, [timerRodando, segundosRestantes]);

  // 3. Carrega receitas salvas quando o usuario entra ou muda para a aba 'salvas'
  useEffect(() => {
    if (usuarioLogado && abaAtiva === 'salvas') {
      carregarReceitasSalvas();
    }
  }, [usuarioLogado, abaAtiva]);

  async function dispararAlertaTimerFinalizado() {
    Alert.alert('Tempo esgotado!', 'O tempo de cozimento chegou a zero!');
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Timer de Cozinha Finalizado!',
          body: 'O tempo de cozimento terminou. Confira sua receita!',
          sound: true,
        },
        trigger: null,
      });
    } catch (e) {
      console.log('Erro ao notificar:', e);
    }
  }

  function iniciarTimer() {
    const mins = parseFloat(minutosTimer.replace(',', '.'));
    if (isNaN(mins) || mins <= 0) {
      Alert.alert('Tempo invalido', 'Digite um numero maior que zero para os minutos.');
      return;
    }
    const totalSegundos = Math.round(mins * 60);
    setSegundosRestantes(totalSegundos);
    setTimerRodando(true);
  }

  function pararTimer() {
    setTimerRodando(false);
    setSegundosRestantes(0);
  }

  function formatarTempo(seg) {
    const m = Math.floor(seg / 60);
    const s = seg % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // --- Funcoes de Autenticacao e Biometria ---
  async function verificarBiometriaAutomatica(clicouNoBotao = false) {
    try {
      const usuarioSalvo = await AsyncStorage.getItem('@usuario_salvo');

      if (!usuarioSalvo) {
        if (clicouNoBotao) {
          Alert.alert(
            'Primeiro acesso',
            'Para usar a biometria, faca seu primeiro login digitando usuario e senha!'
          );
        }
        return;
      }

      const compativel = await LocalAuthentication.hasHardwareAsync();
      const possuiBiometria = await LocalAuthentication.isEnrolledAsync();

      if (!compativel || !possuiBiometria) {
        if (clicouNoBotao) {
          Alert.alert('Indisponivel', 'Este dispositivo nao possui biometria configurada.');
        }
        return;
      }

      const resultado = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Entrar com Biometria',
        fallbackLabel: 'Usar senha',
      });

      if (resultado.success) {
        const { data, error } = await supabase
          .from('usuario')
          .select('id, usuario')
          .eq('usuario', usuarioSalvo)
          .single();

        if (data && !error) {
          setUsuarioLogado(data);
          setAbaAtiva('buscar');
        }
      }
    } catch (e) {
      console.log('Erro na biometria:', e);
    }
  }

  async function lidarComCadastro() {
    if (!usuarioInput.trim() || !senhaInput.trim()) {
      Alert.alert('Atencao', 'Preencha o nome de usuario e a senha!');
      return;
    }

    try {
      const { data: existente } = await supabase
        .from('usuario')
        .select('usuario')
        .eq('usuario', usuarioInput.trim())
        .maybeSingle();

      if (existente) {
        Alert.alert('Ops!', 'Este nome de usuario ja existe. Escolha outro.');
        return;
      }

      const { error } = await supabase
        .from('usuario')
        .insert([{ usuario: usuarioInput.trim(), senha: senhaInput }]);

      if (error) throw error;

      Alert.alert('Sucesso!', 'Conta criada! Agora faca login com seu usuario e senha.');
      setModoCadastro(false);
      setSenhaInput('');
    } catch (error) {
      Alert.alert('Erro no cadastro', error.message);
    }
  }

  async function lidarComLogin() {
    if (!usuarioInput.trim() || !senhaInput.trim()) {
      Alert.alert('Atencao', 'Preencha usuario e senha!');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('usuario')
        .select('id, usuario, senha')
        .eq('usuario', usuarioInput.trim())
        .eq('senha', senhaInput)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        Alert.alert('Erro', 'Usuario ou senha incorretos!');
        return;
      }

      await AsyncStorage.setItem('@usuario_salvo', data.usuario);
      setUsuarioLogado(data);
      setAbaAtiva('buscar');
    } catch (error) {
      Alert.alert('Erro no login', error.message);
    }
  }

  function abrirEdicaoConta() {
    setNovoUsuarioInput(usuarioLogado?.usuario || '');
    setNovaSenhaInput('');
    setEditandoConta(true);
  }

  async function atualizarDadosConta() {
    if (!usuarioLogado) return;

    const usuarioLimpo = novoUsuarioInput.trim();
    if (!usuarioLimpo || !novaSenhaInput.trim()) {
      Alert.alert('Atencao', 'Preencha o novo nome de usuario e a nova senha!');
      return;
    }

    setSalvandoConta(true);
    try {
      const { data: conflito } = await supabase
        .from('usuario')
        .select('id')
        .eq('usuario', usuarioLimpo)
        .neq('id', usuarioLogado.id)
        .maybeSingle();

      if (conflito) {
        Alert.alert('Ops!', 'Este nome de usuario ja esta em uso por outra conta.');
        return;
      }

      const { data, error } = await supabase
        .from('usuario')
        .update({
          usuario: usuarioLimpo,
          senha: novaSenhaInput,
        })
        .eq('id', usuarioLogado.id)
        .select('id, usuario, senha')
        .single();

      if (error) throw error;

      const usuarioAtualizado = data || {
        ...usuarioLogado,
        usuario: usuarioLimpo,
        senha: novaSenhaInput,
      };

      setUsuarioLogado(usuarioAtualizado);
      setUsuarioInput(usuarioAtualizado.usuario);

      const usuarioSalvoStorage = await AsyncStorage.getItem('@usuario_salvo');
      if (usuarioSalvoStorage) {
        await AsyncStorage.setItem('@usuario_salvo', usuarioAtualizado.usuario);
      }

      setEditandoConta(false);
      setNovaSenhaInput('');
      Alert.alert('Atualizado!', 'Seus dados cadastrais foram atualizados com sucesso.');
    } catch (err) {
      Alert.alert('Erro ao atualizar', err.message);
    } finally {
      setSalvandoConta(false);
    }
  }

  function fazerLogout() {
    pararNaracao();
    pararTimer();
    setEditandoConta(false);
    setNovaSenhaInput('');
    setReceitaSelecionada(null);
    setVeioDeSalvas(false);
    setUsuarioLogado(null);
    setSenhaInput('');
  }

  async function apagarConta() {
    if (!usuarioLogado) return;

    Alert.alert(
      'Apagar conta',
      `Tem certeza que deseja apagar permanentemente a conta "${usuarioLogado.usuario}" e suas receitas salvas?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase
                .from('usuario_receita')
                .delete()
                .eq('usuario_id', usuarioLogado.id);

              const { error } = await supabase
                .from('usuario')
                .delete()
                .eq('id', usuarioLogado.id);

              if (error) throw error;

              await AsyncStorage.removeItem('@usuario_salvo');
              pararNaracao();
              pararTimer();
              setEditandoConta(false);
              setNovaSenhaInput('');
              setReceitaSelecionada(null);
              setVeioDeSalvas(false);
              setReceitasSalvas([]);
              setUsuarioLogado(null);
              setUsuarioInput('');
              setSenhaInput('');

              Alert.alert('Conta apagada', 'Sua conta foi removida com sucesso.');
            } catch (err) {
              Alert.alert('Erro ao apagar conta', err.message);
            }
          },
        },
      ]
    );
  }

  // --- Funcoes de Traducao (PT-BR <-> EN) ---
  async function traduzirTexto(texto, parIdiomas) {
    if (!texto || !texto.trim()) return texto;
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        texto.trim()
      )}&langpair=${encodeURIComponent(parIdiomas)}`;
      const resp = await fetch(url);
      const json = await resp.json();
      const traduzido = json?.responseData?.translatedText;
      if (traduzido && typeof traduzido === 'string') {
        return traduzido.trim();
      }
    } catch (e) {
      console.log('Erro na traducao:', e);
    }
    return texto;
  }

  async function traduzirParaIngles(palavraPt) {
    const normalizada = palavraPt.trim().toLowerCase();
    if (DICIONARIO_INGREDIENTES[normalizada]) {
      return DICIONARIO_INGREDIENTES[normalizada];
    }
    const traduzido = await traduzirTexto(normalizada, 'pt|en');
    return (traduzido || normalizada).toLowerCase().replace(/[^a-z\s]/g, '').trim();
  }

  async function traduzirReceitaParaPtBr(meal) {
    const tituloPt = await traduzirTexto(meal.strMeal, 'en|pt');
    const categoriaPt = meal.strCategory
      ? await traduzirTexto(meal.strCategory, 'en|pt')
      : '';

    const blocosInstrucoes = quebrarTextoEmBlocos(meal.strInstructions || '', 420);
    const blocosTraduzidos = [];
    for (const bloco of blocosInstrucoes) {
      const partePt = await traduzirTexto(bloco, 'en|pt');
      blocosTraduzidos.push(partePt);
    }

    return {
      ...meal,
      tituloPt: tituloPt || meal.strMeal,
      categoriaPt: categoriaPt || meal.strCategory || '',
      instrucoesPt:
        blocosTraduzidos.length > 0
          ? blocosTraduzidos.join(' ')
          : meal.strInstructions || 'Instrucoes nao informadas.',
    };
  }

  // --- Funcoes de Ingredientes e TheMealDB ---
  function adicionarIngrediente() {
    const limpo = ingredienteAtual.trim().toLowerCase();
    if (!limpo) {
      Alert.alert('Digite um ingrediente', 'Ex.: frango, tomate, arroz...');
      return;
    }
    if (listaIngredientes.includes(limpo)) {
      Alert.alert('Ja adicionado', `"${limpo}" ja esta na sua lista.`);
      return;
    }
    setListaIngredientes([...listaIngredientes, limpo]);
    setIngredienteAtual('');
  }

  function removerIngrediente(item) {
    setListaIngredientes(listaIngredientes.filter((ing) => ing !== item));
  }

  async function buscarReceitasPorIngredientes() {
    if (listaIngredientes.length === 0) {
      Alert.alert(
        'Adicione ingredientes',
        'Cadastre pelo menos 1 ingrediente na lista antes de buscar.'
      );
      return;
    }

    setBuscandoReceitas(true);
    setReceitaSelecionada(null);
    setVeioDeSalvas(false);
    setStatusBusca('Traduzindo ingredientes e consultando receitas...');

    try {
      const traduzidos = [];
      for (const ing of listaIngredientes) {
        const en = await traduzirParaIngles(ing);
        traduzidos.push({ pt: ing, en });
      }

      const listasPorIngrediente = [];
      for (const item of traduzidos) {
        const termo = encodeURIComponent(item.en.split(' ')[0]);
        const url = `https://www.themealdb.com/api/json/v1/1/filter.php?i=${termo}`;
        const resp = await fetch(url);
        const data = await resp.json();
        listasPorIngrediente.push(Array.isArray(data.meals) ? data.meals : []);
      }

      let filtradas = listasPorIngrediente[0] || [];
      for (let i = 1; i < listasPorIngrediente.length; i++) {
        const idsAtual = new Set(listasPorIngrediente[i].map((m) => m.idMeal));
        filtradas = filtradas.filter((m) => idsAtual.has(m.idMeal));
      }

      if (filtradas.length === 0 && listasPorIngrediente.length > 1) {
        const mapaContagem = new Map();
        for (const lista of listasPorIngrediente) {
          for (const meal of lista) {
            const atual = mapaContagem.get(meal.idMeal) || { meal, count: 0 };
            atual.count += 1;
            mapaContagem.set(meal.idMeal, atual);
          }
        }
        filtradas = Array.from(mapaContagem.values())
          .sort((a, b) => b.count - a.count)
          .map((entry) => entry.meal);

        setStatusBusca(
          `Sem receita com todos juntos. Mostrando ${filtradas.length} compativeis parciais (${traduzidos
            .map((t) => `${t.pt} -> ${t.en}`)
            .join(', ')}).`
        );
      } else {
        setStatusBusca(
          `${filtradas.length} receita(s) encontrada(s) (${traduzidos
            .map((t) => `${t.pt} -> ${t.en}`)
            .join(', ')}).`
        );
      }

      setReceitasEncontradas(filtradas);
    } catch (error) {
      Alert.alert('Erro na busca', 'Nao foi possivel buscar receitas agora. Tente novamente.');
      setStatusBusca('');
    } finally {
      setBuscandoReceitas(false);
    }
  }

  async function abrirDetalhesReceita(idMeal, deSalvas = false) {
    pararNaracao();
    pararTimer();
    setVeioDeSalvas(deSalvas);
    setCarregandoDetalhes(true);
    setTraduzindoReceita(true);
    try {
      const url = `https://www.themealdb.com/api/json/v1/1/lookup.php?i=${idMeal}`;
      const resp = await fetch(url);
      const data = await resp.json();
      const meal = data?.meals?.[0] || null;

      if (!meal) {
        setReceitaSelecionada(null);
        return;
      }

      setReceitaSelecionada({
        ...meal,
        tituloPt: meal.strMeal,
        categoriaPt: meal.strCategory || '',
        instrucoesPt: meal.strInstructions || 'Instrucoes nao informadas.',
      });
      setCarregandoDetalhes(false);

      const receitaTraduzida = await traduzirReceitaParaPtBr(meal);
      setReceitaSelecionada(receitaTraduzida);
    } catch (e) {
      Alert.alert('Erro', 'Nao foi possivel carregar os detalhes da receita.');
    } finally {
      setCarregandoDetalhes(false);
      setTraduzindoReceita(false);
    }
  }

  // --- Narracao por Voz (expo-speech) ---
  function narrarReceita(meal) {
    if (!meal) return;
    if (falando) {
      pararNaracao();
      return;
    }

    const nomeFalado = meal.tituloPt || meal.strMeal;
    const preparoFalado =
      meal.instrucoesPt || meal.strInstructions || 'Sem instrucoes disponiveis.';
    const textoParaFalar = `Receita: ${nomeFalado}. Modo de preparo: ${preparoFalado}`;

    setFalando(true);
    Speech.speak(textoParaFalar, {
      language: 'pt-BR',
      onDone: () => setFalando(false),
      onStopped: () => setFalando(false),
      onError: () => setFalando(false),
    });
  }

  function pararNaracao() {
    Speech.stop();
    setFalando(false);
  }

  // --- Salvar, Excluir e Carregar Receitas no Supabase ---
  async function salvarReceitaNoBanco(meal) {
    if (!usuarioLogado || !meal) return;

    try {
      const caminhoInfo = JSON.stringify({
        nome: meal.tituloPt || meal.strMeal,
        nomeOriginal: meal.strMeal,
        thumb: meal.strMealThumb,
        categoria: meal.categoriaPt || meal.strCategory || '',
      });

      const { error: erroReceita } = await supabase
        .from('receita')
        .upsert([{ id: String(meal.idMeal), caminho: caminhoInfo }], { onConflict: 'id' });

      if (erroReceita) throw erroReceita;

      const { data: vinculoExistente } = await supabase
        .from('usuario_receita')
        .select('id')
        .eq('usuario_id', usuarioLogado.id)
        .eq('receita_id', String(meal.idMeal))
        .maybeSingle();

      if (vinculoExistente) {
        Alert.alert('Ja salva', 'Essa receita ja esta na sua aba de receitas salvas!');
        return;
      }

      const { error: erroVinculo } = await supabase.from('usuario_receita').insert([
        {
          usuario_id: usuarioLogado.id,
          receita_id: String(meal.idMeal),
        },
      ]);

      if (erroVinculo) throw erroVinculo;

      Alert.alert('Salva!', `"${meal.tituloPt || meal.strMeal}" foi salva com sucesso.`);
    } catch (e) {
      Alert.alert('Erro ao salvar', e.message);
    }
  }

  async function excluirReceitaSalva(meal) {
    if (!usuarioLogado || !meal) return;

    try {
      const { error } = await supabase
        .from('usuario_receita')
        .delete()
        .eq('usuario_id', usuarioLogado.id)
        .eq('receita_id', String(meal.idMeal));

      if (error) throw error;

      pararNaracao();
      pararTimer();
      setReceitaSelecionada(null);
      setVeioDeSalvas(false);
      await carregarReceitasSalvas();
      Alert.alert('Removida', `"${meal.tituloPt || meal.strMeal}" foi removida das salvas.`);
    } catch (e) {
      Alert.alert('Erro ao excluir', e.message);
    }
  }

  async function carregarReceitasSalvas() {
    if (!usuarioLogado) return;
    setCarregandoSalvas(true);
    try {
      const { data, error } = await supabase
        .from('usuario_receita')
        .select('id, receita_id, receita(id, caminho)')
        .eq('usuario_id', usuarioLogado.id);

      if (error) throw error;

      const formatadas = (data || []).map((row) => {
        let info = { nome: row.receita_id, thumb: '', categoria: '' };
        if (row.receita?.caminho) {
          try {
            info = { ...info, ...JSON.parse(row.receita.caminho) };
          } catch {
            info.nome = row.receita.caminho;
          }
        }
        return {
          vinculoId: row.id,
          idMeal: row.receita_id,
          ...info,
        };
      });

      setReceitasSalvas(formatadas);
    } catch (e) {
      Alert.alert('Erro', 'Nao foi possivel carregar as receitas salvas.');
    } finally {
      setCarregandoSalvas(false);
    }
  }

  // ================= TELA 1: Splash Screen =================
  if (estaCarregandoSplash) {
    return (
      <View style={styles.splashContainer}>
        <Image
          source={require('./assets/logo.png')}
          style={styles.logoSplash}
          resizeMode="contain"
        />
        <ActivityIndicator size="large" color="#FFFFFF" style={{ marginTop: 20 }} />
        <Text style={styles.splashTexto}>Carregando receitas...</Text>
      </View>
    );
  }

  // ================= TELA 2: Login e Cadastro =================
  if (!usuarioLogado) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={styles.scrollLogin}
          keyboardShouldPersistTaps="handled"
        >
          <Image
            source={require('./assets/logo.png')}
            style={styles.logoLogin}
            resizeMode="contain"
          />

          <Text style={styles.tituloApp}>Geladeira Michelin</Text>
          <Text style={styles.subtituloApp}>
            {modoCadastro ? 'Crie sua conta' : 'O MasterChef na sua geladeira'}
          </Text>

          <View style={styles.inputContainer}>
            <View style={styles.rotuloComIcone}>
              <IconeApp source={ICONES.usuario} size={16} />
              <Text style={styles.rotuloInput}>Usuario</Text>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Digite seu usuario"
              placeholderTextColor="#999"
              value={usuarioInput}
              onChangeText={setUsuarioInput}
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.rotuloInput}>Senha</Text>
            <TextInput
              style={styles.input}
              placeholder="Digite sua senha"
              placeholderTextColor="#999"
              secureTextEntry
              value={senhaInput}
              onChangeText={setSenhaInput}
              autoCapitalize="none"
            />
          </View>

          <BotaoAnimado
            style={styles.botaoPrincipal}
            onPress={modoCadastro ? lidarComCadastro : lidarComLogin}
          >
            <Text style={styles.textoBotao}>
              {modoCadastro ? 'Cadastrar Conta' : 'Entrar'}
            </Text>
          </BotaoAnimado>

          {!modoCadastro && (
            <BotaoAnimado
              style={styles.botaoBiometria}
              onPress={() => verificarBiometriaAutomatica(true)}
            >
              <Text style={styles.textoBotaoBiometria}>Entrar com Biometria</Text>
            </BotaoAnimado>
          )}

          <BotaoAnimado
            style={styles.botaoAlternar}
            onPress={() => {
              setModoCadastro(!modoCadastro);
              setSenhaInput('');
            }}
          >
            <Text style={styles.textoAlternar}>
              {modoCadastro
                ? 'Ja tem conta? Fazer Login'
                : 'Nao tem conta? Cadastre-se'}
            </Text>
          </BotaoAnimado>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ================= TELA 3: App Principal Logado =================
  return (
    <View style={styles.container}>
      {/* Cabecalho com logo_branca ao lado dos dois textos */}
      <View style={styles.header}>
        <View style={styles.headerConteudo}>
          <IconeApp source={ICONES.logoBranca} size={80} />
          <View style={styles.headerTextos}>
            <Text style={styles.headerTitulo}>Ola, {usuarioLogado.usuario}</Text>
            <View style={styles.headerLinhaSub}>
              {(timerRodando || segundosRestantes > 0) && (
                <IconeApp source={ICONES.time} size={14} tintColor="#FFEAE3" />
              )}
              <Text style={styles.headerSubtitulo}>
                {timerRodando || segundosRestantes > 0
                  ? `Timer em andamento: ${formatarTempo(segundosRestantes)}`
                  : 'Pronto para cozinhar'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Barra de Abas */}
      <View style={styles.abasContainer}>
        <Pressable
          style={[styles.abaBotao, abaAtiva === 'buscar' && styles.abaAtiva]}
          onPress={() => {
            pararNaracao();
            pararTimer();
            setEditandoConta(false);
            setReceitaSelecionada(null);
            setVeioDeSalvas(false);
            setAbaAtiva('buscar');
          }}
        >
          <View style={styles.conteudoAba}>
            <IconeApp
              source={ICONES.lupa}
              size={16}
              tintColor={abaAtiva === 'buscar' ? COR_PRIMARIA : '#666'}
            />
            <Text style={[styles.abaTexto, abaAtiva === 'buscar' && styles.abaTextoAtivo]}>
              Buscar
            </Text>
          </View>
        </Pressable>

        <Pressable
          style={[styles.abaBotao, abaAtiva === 'salvas' && styles.abaAtiva]}
          onPress={() => {
            pararNaracao();
            pararTimer();
            setEditandoConta(false);
            setReceitaSelecionada(null);
            setVeioDeSalvas(false);
            setAbaAtiva('salvas');
          }}
        >
          <View style={styles.conteudoAba}>
            <IconeApp
              source={ICONES.salvar}
              size={16}
              tintColor={abaAtiva === 'salvas' ? COR_PRIMARIA : '#666'}
            />
            <Text style={[styles.abaTexto, abaAtiva === 'salvas' && styles.abaTextoAtivo]}>
              Salvas
            </Text>
          </View>
        </Pressable>

        <Pressable
          style={[styles.abaBotao, abaAtiva === 'conta' && styles.abaAtiva]}
          onPress={() => {
            pararNaracao();
            pararTimer();
            setReceitaSelecionada(null);
            setVeioDeSalvas(false);
            setAbaAtiva('conta');
          }}
        >
          <View style={styles.conteudoAba}>
            <IconeApp
              source={ICONES.usuario}
              size={16}
              tintColor={abaAtiva === 'conta' ? COR_PRIMARIA : '#666'}
            />
            <Text style={[styles.abaTexto, abaAtiva === 'conta' && styles.abaTextoAtivo]}>
              Conta
            </Text>
          </View>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.conteudoScroll}
        keyboardShouldPersistTaps="handled"
      >
        {carregandoDetalhes && (
          <ActivityIndicator size="large" color={COR_PRIMARIA} style={{ marginVertical: 20 }} />
        )}

        {/* TELA DE DETALHES DA RECEITA */}
        {receitaSelecionada && !carregandoDetalhes && (
          <View style={styles.card}>
            <BotaoAnimado
              style={styles.botaoVoltar}
              onPress={() => {
                pararNaracao();
                pararTimer();
                setReceitaSelecionada(null);
                setVeioDeSalvas(false);
              }}
            >
              <Text style={styles.textoBotaoVoltar}>Voltar</Text>
            </BotaoAnimado>

            <Text style={styles.detalheTitulo}>
              {receitaSelecionada.tituloPt || receitaSelecionada.strMeal}
            </Text>

            {traduzindoReceita && (
              <Text style={styles.traduzindoAviso}>Traduzindo receita para PT-BR...</Text>
            )}

            {receitaSelecionada.strMealThumb ? (
              <Image
                source={{ uri: receitaSelecionada.strMealThumb }}
                style={styles.imagemReceita}
                resizeMode="cover"
              />
            ) : null}

            <View style={styles.linhaAcoes}>
              <BotaoAnimado
                style={styles.botaoAcao}
                onPress={() => narrarReceita(receitaSelecionada)}
              >
                <View style={styles.conteudoBotaoInline}>
                  <IconeApp source={ICONES.som} size={16} tintColor="#FFF" />
                  <Text style={styles.textoBotaoPequeno}>
                    {falando ? 'Parar Voz' : 'Narrar'}
                  </Text>
                </View>
              </BotaoAnimado>

              {veioDeSalvas ? (
                <BotaoAnimado
                  style={styles.botaoPerigoAcao}
                  onPress={() => excluirReceitaSalva(receitaSelecionada)}
                >
                  <View style={styles.conteudoBotaoInline}>
                    <IconeApp source={ICONES.lixo} size={16} tintColor="#FFF" />
                    <Text style={styles.textoBotaoPequeno}>Excluir</Text>
                  </View>
                </BotaoAnimado>
              ) : (
                <BotaoAnimado
                  style={styles.botaoSecundarioAcao}
                  onPress={() => salvarReceitaNoBanco(receitaSelecionada)}
                >
                  <View style={styles.conteudoBotaoInline}>
                    <IconeApp source={ICONES.salvar} size={16} />
                    <Text style={styles.textoBotaoSecundario}>Salvar</Text>
                  </View>
                </BotaoAnimado>
              )}
            </View>

            {/* Timer de Cozimento exclusivamente na tela da receita */}
            <View style={styles.boxTimerReceita}>
              <View style={styles.tituloComIcone}>
                <IconeApp source={ICONES.time} size={20} />
                <Text style={styles.cardTitulo}>Timer de Cozimento</Text>
              </View>
              <View style={styles.linhaTimer}>
                <TextInput
                  style={styles.inputTimer}
                  keyboardType="numeric"
                  value={minutosTimer}
                  onChangeText={setMinutosTimer}
                  placeholder="Min"
                  editable={!timerRodando}
                />
                <Text style={styles.relogioTexto}>{formatarTempo(segundosRestantes)}</Text>
                {!timerRodando ? (
                  <BotaoAnimado style={styles.botaoPequeno} onPress={iniciarTimer}>
                    <View style={styles.conteudoBotaoInline}>
                      <IconeApp source={ICONES.play} size={14} tintColor="#FFF" />
                      <Text style={styles.textoBotaoPequeno}>Iniciar</Text>
                    </View>
                  </BotaoAnimado>
                ) : (
                  <BotaoAnimado style={styles.botaoPerigoPequeno} onPress={pararTimer}>
                    <Text style={styles.textoBotaoPequeno}>Parar</Text>
                  </BotaoAnimado>
                )}
              </View>
            </View>

            <Text style={styles.secaoLabel}>Modo de Preparo:</Text>
            <Text style={styles.instrucoesTexto}>
              {receitaSelecionada.instrucoesPt ||
                receitaSelecionada.strInstructions ||
                'Instrucoes nao informadas.'}
            </Text>
          </View>
        )}

        {/* ABA 1: BUSCAR RECEITAS POR INGREDIENTES */}
        {abaAtiva === 'buscar' && !receitaSelecionada && (
          <View style={styles.card}>
            <View style={styles.tituloComIcone}>
              <IconeApp source={ICONES.lupa} size={20} />
              <Text style={styles.cardTitulo}>Buscar por Ingredientes</Text>
            </View>
            <Text style={styles.dicaTexto}>
              Adicione um ingrediente por vez em portugues. Depois toque em Buscar Receitas.
            </Text>

            <View style={styles.linhaAddIngrediente}>
              <TextInput
                style={styles.inputIngrediente}
                placeholder="Ex.: frango, batata..."
                placeholderTextColor="#999"
                value={ingredienteAtual}
                onChangeText={setIngredienteAtual}
              />
              <BotaoAnimado style={styles.botaoAdd} onPress={adicionarIngrediente}>
                <View style={styles.conteudoBotaoInline}>
                  <IconeApp source={ICONES.mais} size={15} tintColor="#FFF" />
                  <Text style={styles.textoBotaoPequeno}>Add</Text>
                </View>
              </BotaoAnimado>
            </View>

            <View style={styles.listaTags}>
              {listaIngredientes.map((ing) => (
                <BotaoAnimado
                  key={ing}
                  style={styles.tagIngrediente}
                  onPress={() => removerIngrediente(ing)}
                >
                  <View style={styles.conteudoBotaoInline}>
                    <Text style={styles.tagTexto}>{ing}</Text>
                    <IconeApp source={ICONES.lixo} size={14} />
                  </View>
                </BotaoAnimado>
              ))}
            </View>

            <BotaoAnimado style={styles.botaoPrincipal} onPress={buscarReceitasPorIngredientes}>
              <View style={styles.conteudoBotaoInline}>
                <IconeApp source={ICONES.lupa} size={16} tintColor="#FFF" />
                <Text style={styles.textoBotao}>Buscar Receitas</Text>
              </View>
            </BotaoAnimado>

            {buscandoReceitas && (
              <ActivityIndicator
                size="large"
                color={COR_PRIMARIA}
                style={{ marginTop: 16 }}
              />
            )}

            {statusBusca ? <Text style={styles.statusTexto}>{statusBusca}</Text> : null}

            {receitasEncontradas.map((meal) => (
              <Pressable
                key={meal.idMeal}
                style={styles.itemReceita}
                onPress={() => abrirDetalhesReceita(meal.idMeal, false)}
              >
                {meal.strMealThumb ? (
                  <Image
                    source={{ uri: meal.strMealThumb }}
                    style={styles.thumbReceita}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={styles.infoReceita}>
                  <Text style={styles.nomeReceita}>{meal.strMeal}</Text>
                  <Text style={styles.toqueDetalhe}>Toque para traduzir, ouvir e cozinhar</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* ABA 2: RECEITAS SALVAS */}
        {abaAtiva === 'salvas' && !receitaSelecionada && (
          <View style={styles.card}>
            <View style={styles.tituloComIcone}>
              <IconeApp source={ICONES.salvar} size={20} />
              <Text style={styles.cardTitulo}>Minhas Receitas Salvas</Text>
            </View>

            {carregandoSalvas ? (
              <ActivityIndicator size="large" color={COR_PRIMARIA} style={{ marginTop: 16 }} />
            ) : receitasSalvas.length === 0 ? (
              <Text style={styles.dicaTexto}>
                Nenhuma receita salva ainda. Busque uma receita e toque em Salvar!
              </Text>
            ) : (
              receitasSalvas.map((item) => (
                <Pressable
                  key={`${item.vinculoId}-${item.idMeal}`}
                  style={styles.itemReceita}
                  onPress={() => abrirDetalhesReceita(item.idMeal, true)}
                >
                  {item.thumb ? (
                    <Image
                      source={{ uri: item.thumb }}
                      style={styles.thumbReceita}
                      resizeMode="cover"
                    />
                  ) : null}
                  <View style={styles.infoReceita}>
                    <Text style={styles.nomeReceita}>{item.nome}</Text>
                    <Text style={styles.toqueDetalhe}>Toque para abrir e narrar</Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* ABA 3: CONTA */}
        {abaAtiva === 'conta' && !receitaSelecionada && (
          <View style={styles.card}>
            <View style={styles.tituloComIcone}>
              <IconeApp source={ICONES.usuario} size={20} />
              <Text style={styles.cardTitulo}>Minha Conta</Text>
            </View>
            <Text style={styles.dicaTexto}>Usuario conectado: {usuarioLogado.usuario}</Text>

            {!editandoConta ? (
              <BotaoAnimado style={styles.botaoBiometria} onPress={abrirEdicaoConta}>
                <Text style={styles.textoBotaoBiometria}>Editar Usuario e Senha</Text>
              </BotaoAnimado>
            ) : (
              <View style={styles.boxEdicaoConta}>
                <View style={styles.inputContainer}>
                  <Text style={styles.rotuloInput}>Novo Usuario</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Digite o novo usuario"
                    placeholderTextColor="#999"
                    value={novoUsuarioInput}
                    onChangeText={setNovoUsuarioInput}
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.rotuloInput}>Nova Senha</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Digite a nova senha"
                    placeholderTextColor="#999"
                    secureTextEntry
                    value={novaSenhaInput}
                    onChangeText={setNovaSenhaInput}
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.linhaAcoes}>
                  <BotaoAnimado
                    style={styles.botaoAcao}
                    onPress={atualizarDadosConta}
                    disabled={salvandoConta}
                  >
                    <Text style={styles.textoBotaoPequeno}>
                      {salvandoConta ? 'Salvando...' : 'Salvar Alteracoes'}
                    </Text>
                  </BotaoAnimado>

                  <BotaoAnimado
                    style={styles.botaoSecundarioAcao}
                    onPress={() => {
                      setEditandoConta(false);
                      setNovaSenhaInput('');
                    }}
                  >
                    <Text style={styles.textoBotaoSecundario}>Cancelar</Text>
                  </BotaoAnimado>
                </View>
              </View>
            )}

            <BotaoAnimado style={styles.botaoLogout} onPress={fazerLogout}>
              <View style={styles.conteudoBotaoInline}>
                <IconeApp source={ICONES.sair} size={16} tintColor="#FFF" />
                <Text style={styles.textoBotao}>Sair da Conta</Text>
              </View>
            </BotaoAnimado>

            <BotaoAnimado style={styles.botaoApagarConta} onPress={apagarConta}>
              <View style={styles.conteudoBotaoInline}>
                <IconeApp source={ICONES.lixo} size={16} tintColor="#FFF" />
                <Text style={styles.textoBotao}>Apagar Conta</Text>
              </View>
            </BotaoAnimado>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    backgroundColor: COR_PRIMARIA,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoSplash: {
    width: 180,
    height: 180,
  },
  splashTexto: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 14,
  },
  container: {
    flex: 1,
    backgroundColor: '#F7F7F7',
  },
  scrollLogin: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoLogin: {
    width: 110,
    height: 110,
    marginBottom: 10,
  },
  tituloApp: {
    fontSize: 26,
    fontWeight: 'bold',
    color: COR_PRIMARIA,
  },
  subtituloApp: {
    fontSize: 14,
    color: '#666',
    marginBottom: 22,
  },
  inputContainer: {
    width: '100%',
    marginBottom: 14,
  },
  rotuloComIcone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  rotuloInput: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  input: {
    width: '100%',
    height: 48,
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#333',
  },
  botaoPrincipal: {
    width: '100%',
    height: 48,
    backgroundColor: COR_PRIMARIA,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  textoBotao: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  botaoBiometria: {
    width: '100%',
    height: 46,
    borderWidth: 2,
    borderColor: COR_PRIMARIA,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    backgroundColor: '#FFF',
  },
  textoBotaoBiometria: {
    color: COR_PRIMARIA,
    fontSize: 15,
    fontWeight: 'bold',
  },
  botaoAlternar: {
    marginTop: 18,
    padding: 8,
  },
  textoAlternar: {
    color: COR_PRIMARIA,
    fontSize: 14,
    fontWeight: '600',
  },
  header: {
    backgroundColor: COR_PRIMARIA,
    paddingTop: 46,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  headerConteudo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerTextos: {
    flex: 1,
    flexDirection: 'column',
    justifyContent: 'center',
  },
  headerLinhaSub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  headerTitulo: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSubtitulo: {
    color: '#FFEAE3',
    fontSize: 13,
  },
  abasContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  abaBotao: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  abaAtiva: {
    borderBottomColor: COR_PRIMARIA,
  },
  conteudoAba: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  abaTexto: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  abaTextoAtivo: {
    color: COR_PRIMARIA,
    fontWeight: 'bold',
  },
  conteudoScroll: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECECEC',
  },
  tituloComIcone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  cardTitulo: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#222',
  },
  dicaTexto: {
    fontSize: 13,
    color: '#666',
    marginBottom: 12,
  },
  boxEdicaoConta: {
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 10,
    padding: 12,
    marginTop: 6,
    marginBottom: 8,
  },
  boxTimerReceita: {
    backgroundColor: '#FFF7F4',
    borderWidth: 1,
    borderColor: '#FFD6C7',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  linhaTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  inputTimer: {
    width: 70,
    height: 42,
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: '#DDD',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 16,
    color: '#333',
  },
  relogioTexto: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COR_PRIMARIA,
  },
  botaoPequeno: {
    backgroundColor: COR_PRIMARIA,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  botaoPerigoPequeno: {
    backgroundColor: '#B00020',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  textoBotaoPequeno: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  conteudoBotaoInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  linhaAddIngrediente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputIngrediente: {
    flex: 1,
    height: 44,
    borderWidth: 1.5,
    borderColor: '#DDD',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#333',
  },
  botaoAdd: {
    backgroundColor: COR_PRIMARIA,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listaTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 12,
  },
  tagIngrediente: {
    backgroundColor: '#FFE8E0',
    borderWidth: 1,
    borderColor: COR_PRIMARIA,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  tagTexto: {
    color: COR_PRIMARIA,
    fontWeight: 'bold',
    fontSize: 13,
  },
  statusTexto: {
    marginTop: 12,
    fontSize: 13,
    color: '#555',
    fontStyle: 'italic',
  },
  itemReceita: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  thumbReceita: {
    width: 68,
    height: 68,
    borderRadius: 8,
  },
  infoReceita: {
    flex: 1,
    marginLeft: 12,
  },
  nomeReceita: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#222',
  },
  toqueDetalhe: {
    fontSize: 12,
    color: COR_PRIMARIA,
    marginTop: 4,
  },
  botaoVoltar: {
    alignSelf: 'flex-start',
    marginBottom: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#F2F2F2',
    borderRadius: 6,
  },
  textoBotaoVoltar: {
    color: '#333',
    fontWeight: '600',
    fontSize: 13,
  },
  detalheTitulo: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#222',
    marginBottom: 6,
  },
  traduzindoAviso: {
    fontSize: 12,
    color: COR_PRIMARIA,
    marginBottom: 10,
    fontWeight: '600',
  },
  imagemReceita: {
    width: '100%',
    height: 200,
    borderRadius: 10,
    marginBottom: 12,
  },
  linhaAcoes: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  botaoAcao: {
    flex: 1,
    backgroundColor: COR_PRIMARIA,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoSecundarioAcao: {
    flex: 1,
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: COR_PRIMARIA,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoPerigoAcao: {
    flex: 1,
    backgroundColor: '#B00020',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotaoSecundario: {
    color: COR_PRIMARIA,
    fontWeight: 'bold',
    fontSize: 14,
  },
  secaoLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 6,
  },
  instrucoesTexto: {
    fontSize: 14,
    lineHeight: 21,
    color: '#444',
  },
  botaoLogout: {
    width: '100%',
    height: 46,
    backgroundColor: COR_PRIMARIA,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  botaoApagarConta: {
    width: '100%',
    height: 46,
    backgroundColor: '#B00020',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  botaoPressionado: {
    transform: [{ scale: 0.96 }],
    opacity: 0.85,
  },
});