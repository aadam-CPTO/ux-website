export interface DiffItem { type: 'aligned' | 'tension' | 'priority'; text: string; respondents?: string[] }

export interface LayoutSpec {
  version: 1
  respondentId: string
  stakeholder: { name: string; role: string; layer: string }
  page: {
    hero: { headline: string; sub: string; cta: string; visual: string; layout: string }
    sections: { order: number; section: string; rationale: string }[]
    palette: { name: string; hex: string; role: string }[]
    typography: { primary: string; accent: string }
    conversion: { aboveFoldPriority: string; trustSignals: string; mobileDelta: string }
    openTensions: string[]
  }
}

export interface SynthesisSpec {
  version: 1
  sessionId: string
  projectName: string
  items: DiffItem[]
}

export interface FigmaFeed {
  session: { id: string; projectName: string; status: string }
  layouts: LayoutSpec[]
  synthesis: SynthesisSpec | null
}
