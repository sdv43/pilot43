import type {
  ContextReportQuery,
  ContextReportSectionMap,
  ContextReportSummary,
} from "@pilot43/protocol"

import {
  makeReportSections,
  makeReportSummary,
} from "@pilot43/web/testing/context-report-fixtures"

export interface MockReportData {
  sections: ContextReportSectionMap
  summary: ContextReportSummary
}

export function createMockReportData(
  overrides?: Partial<ContextReportSummary>,
): MockReportData {
  return {
    sections: makeReportSections(),
    summary: makeReportSummary(overrides),
  }
}

export function resolveReportSummary(
  data: MockReportData,
  query: ContextReportQuery,
): ContextReportSummary {
  if (!query.model.name) {
    return data.summary
  }

  return {
    ...data.summary,
    contextWindow: query.model.contextWindow ?? data.summary.contextWindow,
    modelName: query.model.name,
  }
}
