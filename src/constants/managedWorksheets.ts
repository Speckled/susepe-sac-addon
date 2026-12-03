import {
  activeSuspiciousSheetName,
  activeViolationsSheetName,
  suspiciousHeaders,
  violationHeaders,
  monitoredHeaders,
} from '../types/addon'
import {
  suspiciousProcedenciaOptions,
  violationSolutionOptions,
} from './operationOptions'
import type { WorksheetConfig } from '../services/googleSheetsService'

export const violationsWorksheetConfig = {
  name: activeViolationsSheetName,
  headers: violationHeaders,
  validations: [
    {
      columnHeader: 'Solução',
      options: violationSolutionOptions,
    },
  ],
} satisfies WorksheetConfig

export const suspiciousWorksheetConfig = {
  name: activeSuspiciousSheetName,
  headers: suspiciousHeaders,
  validations: [
    {
      columnHeader: 'Procedência',
      options: suspiciousProcedenciaOptions,
    },
  ],
} satisfies WorksheetConfig

export const monitoredWorksheetConfig = {
  name: 'Monitorados',
  headers: monitoredHeaders,
} satisfies WorksheetConfig

export const MANAGED_WORKSHEETS: readonly WorksheetConfig[] = [
  violationsWorksheetConfig,
  suspiciousWorksheetConfig,
  monitoredWorksheetConfig,
]
