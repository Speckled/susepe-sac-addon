import type {
  SuspiciousCategory,
  SuspiciousHandledStatus,
  ViolationHistoryType,
  ViolationResolutionAction,
  ViolationTypeValue,
} from '../types/addon'
import type { SuspiciousHandleStatus } from '../types/sac'

export interface SelectOption<T> {
  value: T
  label: string
}

export type RegionValue =
  | '10ª Região'
  | '1ª Região'
  | '2ª Região'
  | '3ª Região'
  | '4ª Região'
  | '5ª Região'
  | '6ª Região'
  | '7ª Região'
  | '8ª Região'
  | 'Central'
  | 'DME'

export interface LocationOption extends SelectOption<string> {
  region: RegionValue
}

export const regionOptions: readonly SelectOption<RegionValue>[] = [
  { value: '10ª Região', label: '10ª Região' },
  { value: '1ª Região', label: '1ª Região' },
  { value: '2ª Região', label: '2ª Região' },
  { value: '3ª Região', label: '3ª Região' },
  { value: '4ª Região', label: '4ª Região' },
  { value: '5ª Região', label: '5ª Região' },
  { value: '6ª Região', label: '6ª Região' },
  { value: '7ª Região', label: '7ª Região' },
  { value: '8ª Região', label: '8ª Região' },
  { value: 'Central', label: 'Central' },
  { value: 'DME', label: 'DME' },
]

export const locationOptions: readonly LocationOption[] = [
  { value: '7', label: '10ª Região - Complexo Charqueadas', region: '10ª Região' },
  { value: '196', label: '10ª Região - CPPA', region: '10ª Região' },
  { value: '198', label: '10ª Região - IPGSM', region: '10ª Região' },
  { value: '6', label: '10ª Região - IPME 10', region: '10ª Região' },
  { value: '65', label: '10ª Região - NUGESP', region: '10ª Região' },
  { value: '182', label: '10ª Região - SEDE', region: '10ª Região' },
  { value: '113', label: '1ª Região - Complexo Penitenciário de Canoas', region: '1ª Região' },
  { value: '195', label: '1ª Região - Instituto Penal de Canoas', region: '1ª Região' },
  { value: '8', label: '1ª Região - IPME 1', region: '1ª Região' },
  { value: '112', label: '1ª Região - Penitenciaria Estadual de Canoas I', region: '1ª Região' },
  { value: '63', label: '1ª Região - Penitenciária Estadual de Sapucaia do Sul', region: '1ª Região' },
  { value: '114', label: '1ª Região - Penitenciária Modulada de Montenegro', region: '1ª Região' },
  { value: '9', label: '1ª Região - Penitenciária Modulada Estadual de Osório', region: '1ª Região' },
  { value: '185', label: '1ª Região - Presídio Estadual Feminino de Torres', region: '1ª Região' },
  { value: '99', label: '2ª Região - Instituto Penal de Santa Maria', region: '2ª Região' },
  { value: '10', label: '2ª Região - IPME 2', region: '2ª Região' },
  { value: '100', label: '2ª Região - Penitenciária Estadual de Santa Maria', region: '2ª Região' },
  { value: '101', label: '2ª Região - Presídio Estadual de Agudo', region: '2ª Região' },
  { value: '102', label: '2ª Região - Presídio Estadual de Caçapava do Sul', region: '2ª Região' },
  { value: '103', label: '2ª Região - Presídio Estadual de Cacequi', region: '2ª Região' },
  { value: '104', label: '2ª Região - Presídio Estadual de Jaguari', region: '2ª Região' },
  { value: '105', label: '2ª Região - Presídio Estadual de Julio de Castilhos', region: '2ª Região' },
  { value: '11', label: '2ª Região - Presídio Estadual de Santiago', region: '2ª Região' },
  { value: '106', label: '2ª Região - Presídio Estadual de São Francisco de Assis', region: '2ª Região' },
  { value: '107', label: '2ª Região - Presídio Estadual de São Sepé', region: '2ª Região' },
  { value: '108', label: '2ª Região - Presídio Estadual de São Vicente do Sul', region: '2ª Região' },
  { value: '109', label: '2ª Região - Presídio Regional de Santa Maria', region: '2ª Região' },
  { value: '13', label: '3ª Região - Instituto Penal de Ijui', region: '3ª Região' },
  { value: '193', label: '3ª Região - Instituto Penal de Santo Ângelo', region: '3ª Região' },
  { value: '12', label: '3ª Região - IPME 3', region: '3ª Região' },
  { value: '19', label: '3ª Região - Penitenciária Estadual de São Luiz Gonzaga', region: '3ª Região' },
  { value: '20', label: '3ª Região - Penitenciária Modulada de Ijui', region: '3ª Região' },
  { value: '17', label: '3ª Região - Presidio Estadual de Cerro Largo', region: '3ª Região' },
  { value: '15', label: '3ª Região - Presidio Estadual de Cruz Alta', region: '3ª Região' },
  { value: '14', label: '3ª Região - Presidio Estadual de Santa Rosa', region: '3ª Região' },
  { value: '18', label: '3ª Região - Presidio Estadual de Santo Cristo', region: '3ª Região' },
  { value: '16', label: '3ª Região - Presidio Estadual de Três Passos', region: '3ª Região' },
  { value: '194', label: '3ª Região - Presídio Regional de Santo Ângelo', region: '3ª Região' },
  { value: '62', label: '4ª Região - Instituto Penal de Passo Fundo - IPPF', region: '4ª Região' },
  { value: '21', label: '4ª Região - IPME 4', region: '4ª Região' },
  { value: '55', label: '4ª Região - Presídio de Carazinho', region: '4ª Região' },
  { value: '56', label: '4ª Região - Presídio de Espumoso', region: '4ª Região' },
  { value: '59', label: '4ª Região - Presídio de Getúlio Vargas', region: '4ª Região' },
  { value: '54', label: '4ª Região - Presídio de Irai', region: '4ª Região' },
  { value: '57', label: '4ª Região - Presídio de Lagoa Vermelha', region: '4ª Região' },
  { value: '58', label: '4ª Região - Presídio de Sarandi', region: '4ª Região' },
  { value: '53', label: '4ª Região - Presidio de Soledade', region: '4ª Região' },
  { value: '23', label: '4ª Região - Presídio Estadual de Erechim', region: '4ª Região' },
  { value: '22', label: '4ª Região - Presídio Estadual de Frederico Westphalen', region: '4ª Região' },
  { value: '60', label: '4ª Região - Presídio Palmeira Das Missões', region: '4ª Região' },
  { value: '61', label: '4ª Região - Presídio regional de Passo Fundo - PRPF', region: '4ª Região' },
  { value: '24', label: '5ª Região - IPME 5', region: '5ª Região' },
  { value: '25', label: '5ª Região - Penitenicária Estadual de Rio Grande', region: '5ª Região' },
  { value: '28', label: '5ª Região - Presídio Estadual de Camaquã', region: '5ª Região' },
  { value: '66', label: '5ª Região - Presídio Estadual de Canguçu', region: '5ª Região' },
  { value: '27', label: '5ª Região - Presídio Estadual de Jaguarão', region: '5ª Região' },
  { value: '26', label: '5ª Região - Presídio Estadual de Santa Vitória do Palmar', region: '5ª Região' },
  { value: '30', label: '6ª Região - Instituto Penal de Bagé', region: '6ª Região' },
  { value: '31', label: '6ª Região - Instituto Penal de Uruguaiana', region: '6ª Região' },
  { value: '29', label: '6ª Região - IPME 6', region: '6ª Região' },
  { value: '32', label: '6ª Região - Penitenciária Estadual de Santana do Livramento', region: '6ª Região' },
  { value: '33', label: '6ª Região - Penitenciária Modulada Estadual de Uruguaiana', region: '6ª Região' },
  { value: '34', label: '6ª Região - Presídio Estadual de Alegrete', region: '6ª Região' },
  { value: '35', label: '6ª Região - Presídio Estadual de Dom Pedrito', region: '6ª Região' },
  { value: '36', label: '6ª Região - Presídio Estadual de Itaqui', region: '6ª Região' },
  { value: '37', label: '6ª Região - Presídio Estadual de Lavras do Sul', region: '6ª Região' },
  { value: '38', label: '6ª Região - Presídio Estadual de Quaraí', region: '6ª Região' },
  { value: '39', label: '6ª Região - Presídio Estadual de Rosário do Sul', region: '6ª Região' },
  { value: '40', label: '6ª Região - Presídio Estadual de São Borja', region: '6ª Região' },
  { value: '41', label: '6ª Região - Presídio Estadual de São Gabriel', region: '6ª Região' },
  { value: '42', label: '6ª Região - Presídio Regional de Bagé', region: '6ª Região' },
  { value: '43', label: '7ª Região - IPME 7', region: '7ª Região' },
  { value: '44', label: '7ª Região - Penitenciária Estadual de Bento Gonçalves', region: '7ª Região' },
  { value: '110', label: '7ª Região - Penitenciária Estadual de Caxias do Sul', region: '7ª Região' },
  { value: '111', label: '7ª Região - Penitenciária Regional de Caxias do Sul', region: '7ª Região' },
  { value: '46', label: '7ª Região - Presídio Estadual de Canela', region: '7ª Região' },
  { value: '47', label: '7ª Região - Presídio Estadual de Guaporé', region: '7ª Região' },
  { value: '45', label: '7ª Região - Presídio estadual de Nova Prata', region: '7ª Região' },
  { value: '48', label: '7ª Região - Presídio estadual de São Francisco de Paula', region: '7ª Região' },
  { value: '49', label: '7ª Região - Presídio Estadual de Vacaria', region: '7ª Região' },
  { value: '51', label: '8ª Região - Anexo do Presídio Estadual de Lajeado', region: '8ª Região' },
  { value: '50', label: '8ª Região - IPME 8', region: '8ª Região' },
  { value: '192', label: '8ª Região - Penitenciária Estadual de Venâncio Aires', region: '8ª Região' },
  { value: '188', label: '8ª Região - Presídio Estadual de Arroio do Meio', region: '8ª Região' },
  { value: '52', label: '8ª Região - Presídio Estadual de Cachoeira do Sul', region: '8ª Região' },
  { value: '189', label: '8ª Região - Presídio Estadual de Candelária', region: '8ª Região' },
  { value: '190', label: '8ª Região - Presídio Estadual de Encantado', region: '8ª Região' },
  { value: '187', label: '8ª Região - Presídio Estadual de Encruzilhada do Sul', region: '8ª Região' },
  { value: '186', label: '8ª Região - Presídio Estadual de Sobradinho', region: '8ª Região' },
  { value: '191', label: '8ª Região - Presídio Estadual Feminino Rio Pardo', region: '8ª Região' },
  { value: '5', label: 'Central - Estabelecimento para Testes', region: 'Central' },
  { value: '4', label: 'DME - DME', region: 'DME' },
]

export const suspiciousCategoryOptions: readonly SelectOption<SuspiciousCategory>[] = [
  { value: 'noGpsMovement', label: 'Suspeita de deslocamento sem GNSS' },
  { value: 'metal', label: 'Suspeita de envelopamento' },
  { value: 'jamming', label: 'Suspeita de Jammer' },
]

export const suspiciousHandledStatusOptions: readonly SelectOption<SuspiciousHandledStatus>[] = [
  { value: false, label: 'Não tratadas' },
  { value: null, label: 'Todas as situações' },
  { value: true, label: 'Tratadas' },
]

export const violationTypeOptions: readonly SelectOption<ViolationTypeValue>[] = [
  { value: 'violationsLVL2', label: 'Todas as violações nível 2' },
  { value: 'violationsLVL3', label: 'Todas as violações nível 3' },
  { value: '403', label: 'Área de advertência (adv)' },
  { value: '402', label: 'Área de exclusão (exc)' },
  { value: '401', label: 'Área de inclusão (inc)' },
  { value: '244', label: 'Ausência de sinal GPS com metal detectado (gpsm)' },
  { value: '102', label: 'Bateria baixa (uBat)' },
  { value: '131', label: 'Fim de bateria (uFib)' },
  { value: '400', label: 'Maria da Penha - Aproximação (aprx)' },
  { value: '128', label: 'Maria da Penha - Botão de pânico (mpp)' },
  { value: '138', label: 'Metal detectado (met)' },
  { value: '107', label: 'Movimento sem sinal de GPS (uMov)' },
  { value: '201', label: 'Rompimento da cinta (tRom)' },
  { value: '105', label: 'Sem sinal de GPRS (gprs)' },
  { value: '133', label: 'Sem sinal de GPRS e GPS (uSip)' },
  { value: '101', label: 'Violação da caixa (uVio)' },
]

export const violationResolutionActionOptions: readonly SelectOption<ViolationResolutionAction>[] = [
  { value: 'justifyAndNotify', label: 'Justificar e notificar' },
  { value: 'justifyOnly', label: 'Apenas justificar' },
  { value: 'notifyOnly', label: 'Apenas notificar' },
]

export const violationHistoryTypeOptions: readonly SelectOption<ViolationHistoryType>[] = [
  { value: 'allViolations', label: 'Todas as violações' },
  { value: 'withoutNotifications', label: 'Sem notificações' },
  { value: 'withoutJustifications', label: 'Sem justificativas' },
  { value: 'openWithoutNotifications', label: 'Abertas sem notificações' },
  { value: 'closedWithoutNotification', label: 'Finalizadas sem notificações' },
  { value: 'openWithNotifications', label: 'Abertas com notificações' },
  { value: 'allPending', label: 'Todas as pendentes' },
  { value: 'justifiedAndNotNotified', label: 'Justificada sem Notificação' },
  { value: 'notifiedAndNotJustified', label: 'Notificada sem Justificativa' },
  { value: 'openAndNotJustified', label: 'Abertas sem justificativas' },
  { value: 'closedAndNotJustified', label: 'Finalizadas sem justificativas' },
  { value: 'onlyOpen', label: 'Em andamento' },
  { value: 'onlyClosed', label: 'Finalizadas' },
  { value: 'justificationStatus|Em análise', label: 'Justificativa: Em análise' },
  { value: 'justificationStatus|Não procedente', label: 'Justificativa: Não procedente' },
  {
    value: 'justificationStatus|Não procedente Resolução 412',
    label: 'Justificativa: Não procedente Resolução 412',
  },
  { value: 'justificationStatus|Procedente', label: 'Justificativa: Procedente' },
  { value: 'justificationStatus|Efeito reflexão', label: 'Justificativa: Efeito reflexão' },
]

export const violationDurationOptions: readonly SelectOption<number | null>[] = [
  { value: null, label: '' },
  { value: 60, label: '1 minuto' },
  { value: 120, label: '2 minutos' },
  { value: 300, label: '5 minutos' },
  { value: 600, label: '10 minutos' },
  { value: 900, label: '15 minutos' },
  { value: 1800, label: '30 minutos' },
  { value: 2700, label: '45 minutos' },
  { value: 3600, label: '1 hora' },
  { value: 7200, label: '2 horas' },
  { value: 10800, label: '3 horas' },
  { value: 14400, label: '4 horas' },
  { value: 21600, label: '6 horas' },
  { value: 43200, label: '12 horas' },
  { value: 86400, label: '24 horas' },
  { value: 172800, label: '48 horas' },
]

export const violationSolutionOptions = [
  'Em análise',
  'Não procedente',
  'Não procedente Resolução 412',
  'Procedente',
  'Efeito reflexão',
] as const

export type ViolationSolutionOption = (typeof violationSolutionOptions)[number]

export const SUSPICIOUS_STATUS_DEFINITIONS = [
  { label: 'Não procedente', status: 'UNSUBSTANTIATED' },
  { label: 'Procedente', status: 'SUBSTANTIATED' },
  { label: 'Inconclusiva', status: 'INCONCLUSIVE' },
] as const satisfies readonly { label: string; status: SuspiciousHandleStatus }[]

export type SuspiciousProcedenciaOption = (typeof SUSPICIOUS_STATUS_DEFINITIONS)[number]['label']

export const suspiciousProcedenciaOptions: readonly SuspiciousProcedenciaOption[] =
  SUSPICIOUS_STATUS_DEFINITIONS.map(({ label }) => label)

export const suspiciousStatusByLabel: ReadonlyMap<string, SuspiciousHandleStatus> = new Map(
  SUSPICIOUS_STATUS_DEFINITIONS.map((def) => [def.label, def.status]),
)
