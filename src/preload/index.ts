import { contextBridge, ipcRenderer } from 'electron'
import type {
  InitiativeSchedulerState,
  InitiativeSchedulerStateResult
} from '../core/conversation/initiative-scheduler-state'
import type { LocalRuntimeLogReadResult } from '../core/diagnostics/initiative-log-analysis'

export interface WebSearchResult {
  title: string
  snippet: string
  url?: string
}

export interface HardwareProfile {
  totalMemoryGB: number
  cpuCores: number
  architecture: string
  gpuName?: string | null
  vramGB?: number | null
  hasDiscreteGpu?: boolean | null
}

export interface OllamaStatus {
  reachable: boolean
  managedByApp: boolean
  pid?: number
}

export interface LocalRuntimeDiagnosticInput {
  source: 'initiative' | 'provider'
  event: string
  provider?: 'ollama' | 'lmstudio' | 'openai-compatible' | 'app'
  model?: string
  endpoint?: string
  status?: number
  durationMs?: number
  delayMs?: number
  reason?: string
  errorCode?: string
}

export interface OllamaPullProgress {
  model: string
  status: string
  progress?: number
  error?: string
}

export interface ImageGeneratePayload {
  prompt: string
  negativePrompt?: string
  userText?: string
  batchSize?: number
  width?: number
  height?: number
  seed?: number
  timeoutMs?: number
  jobId?: string
  provider?: 'pollinations' | 'a1111' | 'cloudflare' | 'smart'
  cloudflareAccountId?: string
  a1111BaseUrl?: string
  steps?: number
  cfgScale?: number
  checkpoint?: string
  referenceImage?: string
  referenceImages?: string[]
  referenceDenoisingStrength?: number
  ipAdapterWeight?: number
  controlNetKind?: string
  title?: string
}

export interface A1111ModelInfo {
  title: string
  modelName: string
  hash?: string
}

export interface ImageGenerateSuccess {
  ok: true
  jobId: string
  filePath: string
  dataUrl: string
  width: number
  height: number
  providerId: string
  model?: string
  seed?: number
  latencyMs: number
  prompt: string
}

export interface ImageGenerateFailure {
  ok: false
  code: string
  error: string
  jobId?: string
}

export type ImageGenerateResult = ImageGenerateSuccess | ImageGenerateFailure

export interface KawaiiAPI {
  pluginsCatalog: () => Promise<{
    ok: boolean
    plugins?: unknown[]
    tools?: unknown[]
    error?: string
  }>
  pluginsRun: (payload: {
    tool?: string
    pluginId?: string
    args?: Record<string, unknown>
  }) => Promise<{ ok: boolean; deferred?: boolean; tool?: string; pluginId?: string; message?: string; error?: string }>
  pluginsRoots: () => Promise<{ ok: boolean; roots?: string[]; error?: string }>
  pluginsList: () => Promise<{ ok: boolean; plugins?: unknown[]; error?: string }>
  webSearch: (query: string, maxResults?: number, opts?: { searxngBaseUrl?: string }) => Promise<WebSearchResult[]>
  getCloudApiKey: () => Promise<string>
  setCloudApiKey: (key: string) => Promise<boolean>
  getProviderKey: (providerId: string) => Promise<string>
  setProviderKey: (providerId: string, key: string) => Promise<boolean>
  getAllProviderKeys: () => Promise<Record<string, string>>
  updateStatus: () => Promise<{ ok: boolean; checking?: boolean; available?: boolean; version?: string; downloaded?: boolean; message?: string; error?: string }>
  updateCheck: () => Promise<{ ok: boolean; checking?: boolean; available?: boolean; version?: string; downloaded?: boolean; message?: string; error?: string }>
  updateInstall: () => Promise<{ ok: boolean; error?: string }>
  getVersion: () => Promise<string>
  agendaSetSnapshot: (payload: {
    items?: unknown[]
    prefs?: unknown
  }) => Promise<{ ok: boolean; count?: number }>
  agendaGetSnapshot: () => Promise<{ ok: boolean; items?: unknown[] }>
  onAgendaSync: (cb: (payload: unknown) => void) => () => void
  onAgendaDue: (cb: (payload: unknown) => void) => () => void
  onOpenChat: (cb: (payload: unknown) => void) => () => void
  notify: (payload: {
    title: string
    body?: string
    silent?: boolean
  }) => Promise<{ ok: boolean; error?: string }>
  getRuntimeMode: () => Promise<'packaged' | 'dev'>
  getHardwareProfile: () => Promise<HardwareProfile>
  openExternal: (url: string) => Promise<void>
  filesToDataUrl: (filePath: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string; path?: string; mime?: string }>
  filesReadTextPath: (filePath: string) => Promise<{ ok: boolean; text?: string; error?: string; path?: string }>
  filesSaveChatBody: (payload: { conversationId: string; json: string }) => Promise<{ ok: boolean; filePath?: string; error?: string }>
  filesReadChatBodyPath: (filePath: string) => Promise<{ ok: boolean; json?: string; error?: string }>
  filesListChatBodies: () => Promise<{
    ok: boolean
    items?: Array<{
      id: string
      path: string
      size: number
      mtimeMs: number
      messageCount?: number
      title?: string
    }>
    error?: string
  }>
  filesReadChatBody: (conversationId: string) => Promise<{ ok: boolean; json?: string; error?: string }>
  filesListLibrary: (options?: { path?: string; offset?: number; limit?: number }) => Promise<{
    ok: boolean
    items?: Array<{
      name: string
      path: string
      kind: 'user' | 'context' | 'images' | 'wardrobe' | 'backups'
      size: number
      mtimeMs: number
      isImage: boolean
      isDirectory: boolean
      exists: boolean
    }>
    path?: string
    offset?: number
    limit?: number
    nextOffset?: number
    warnings?: string[]
    error?: string
  }>
  filesShowInFolder: (filePath: string) => Promise<{ ok: boolean; path?: string; error?: string }>
  filesEnsureDocExtract: (payload: {
    sourcePath?: string
    extractPath?: string
    name?: string
  }) => Promise<{
    ok: boolean
    text?: string
    totalChars?: number
    extractPath?: string
    repaired?: boolean
    error?: string
  }>
  filesExtractText: (payload: {
    name: string
    base64: string
    mime?: string
  }) => Promise<{ ok: boolean; text?: string; error?: string; note?: string }>
  diagnosticsClearExports: () => Promise<{ ok: boolean; removed?: number; dir?: string }>
  diagnosticsListPaths: () => Promise<{
    ok: boolean
    paths: Array<{ id: string; label: string; path: string }>
  }>
  diagnosticsWriteTextFile: (payload: {
    fileName?: string
    content?: string
    subdir?: string
  }) => Promise<{ ok: boolean; filePath?: string; dir?: string }>
  localRuntimeLogAppend: (
    entry: LocalRuntimeDiagnosticInput
  ) => Promise<{ ok: boolean; path?: string; error?: string }>
  localRuntimeLogRead: () => Promise<LocalRuntimeLogReadResult>
  initiativeSchedulerStateLoad: () => Promise<InitiativeSchedulerStateResult>
  initiativeSchedulerStateSave: (
    state: InitiativeSchedulerState
  ) => Promise<InitiativeSchedulerStateResult>
  filesOpenPath: (filePath: string) => Promise<{ ok: boolean; path?: string; error?: string }>
  settingsBackupList: () => Promise<{ ok: boolean; files?: Array<{ name: string; path: string; mtimeMs: number; size: number }>; dir?: string; error?: string }>
  settingsBackupRead: (fileName?: string) => Promise<{ ok: boolean; content?: string; path?: string; error?: string }>
  backupExportFull: (payload: {
    settings?: unknown
    character?: unknown
    chats?: unknown
    memory?: unknown
    primary?: { chatPrimaryPath?: string }
    appVersion?: string
    openAfter?: boolean
  }) => Promise<{ ok: boolean; path?: string; wardrobeFiles?: number; error?: string }>
  backupImportFull: (dirPath?: string) => Promise<{
    ok: boolean
    path?: string
    error?: string
    settings?: unknown
    character?: unknown
    chats?: unknown
    memory?: unknown
    primary?: { chatPrimaryPath?: string }
    wardrobeCopied?: number
  }>
  backupOpenBackupsDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  settingsBackupWrite: (payload: { fileName?: string; content?: string }) => Promise<{ ok: boolean; path?: string; dir?: string; error?: string }>
  pythonRunToolScript: (payload: {
    script?: string
    args?: string[]
    timeoutMs?: number
  }) => Promise<{
    ok: boolean
    code?: number | null
    stdout?: string
    stderr?: string
    json?: unknown
    error?: string
  }>
  settingsBackupListImages: () => Promise<{ ok: boolean; files?: Array<{ path: string; name: string; mtimeMs: number }>; error?: string }>
  filesListKnownDirs: () => Promise<{ ok: boolean; dirs?: Array<{ id: string; label: string; path: string }>; error?: string }>
  filesListWardrobe: () => Promise<{ ok: boolean; items?: Array<{ name: string; path: string; size: number }>; error?: string }>
  filesDescribePath: (filePath: string) => Promise<{
    ok: boolean
    summary?: string
    kind?: string
    size?: number
    mtimeMs?: number
    preview?: string
    error?: string
  }>
  filesClassifyPath: (filePath: string) => Promise<{
    ok: boolean
    category?: string
    tags?: string[]
    summary?: string
    error?: string
  }>
  filesIssueMutationTicket: (payload: {
    op?: 'copy' | 'move' | 'rename' | 'trash' | 'write'
    path?: string
    dest?: string
    newName?: string
    content?: string
    sourceHash?: string
  }) => Promise<{ ok: boolean; ticket?: string; expiresAt?: number; error?: string }>
  filesMutatePath: (payload: {
    op: 'copy' | 'move' | 'rename' | 'trash'
    path: string
    dest?: string
    newName?: string
    dryRun?: boolean
    ticket?: string
  }) => Promise<{ ok: boolean; summary?: string; error?: string; destPath?: string; dryRun?: boolean }>
  filesReadDataUrl: (filePath: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>
  memoryWriteLogAppend: (entry: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>
  filesReadTextFileAllowed: (payload: {
    path: string
    maxChars?: number
  }) => Promise<{
    ok: boolean
    text?: string
    error?: string
    path?: string
    totalChars?: number
    truncated?: boolean
    sourceHash?: string
  }>
  filesWriteTextFileAllowed: (payload: {
    path: string
    content: string
    sourceHash?: string
    dryRun?: boolean
    ticket?: string
  }) => Promise<{ ok: boolean; summary?: string; error?: string; dryRun?: boolean }>
  filesBackupWardrobeFile: (filePath: string) => Promise<{ ok: boolean; path?: string; error?: string }>
  filesToDataUrlFromWardrobeBackup: (originalPath: string) => Promise<{ ok: boolean; dataUrl?: string; path?: string; error?: string }>
  filesSaveWardrobeImage: (payload: {
    fileName?: string
    base64?: string
    dataUrl?: string
  }) => Promise<{ ok: boolean; filePath?: string; dir?: string; error?: string }>
  filesOpenWardrobeDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  filesDeleteWardrobeImage: (filePath: string) => Promise<{ ok: boolean; error?: string }>
  /** A2 — character visual sheet on disk (not localStorage) */
  filesSaveCharacterIdentity: (payload: {
    visualDescription?: string
    visualFromAvatar?: boolean
    name?: string
    personality?: string
    style?: string
    tagline?: string
    relationshipRole?: string
    updatedAt?: number
  }) => Promise<{ ok: boolean; path?: string; error?: string }>
  filesLoadCharacterIdentity: () => Promise<{
    ok: boolean
    missing?: boolean
    visualDescription?: string
    visualFromAvatar?: boolean
    name?: string
    personality?: string
    style?: string
    tagline?: string
    relationshipRole?: string
    updatedAt?: number
    path?: string
    error?: string
  }>
  filesSaveUserVisualImage: (payload: {
    fileName?: string
    base64?: string
    dataUrl?: string
  }) => Promise<{ ok: boolean; filePath?: string; dir?: string; error?: string }>
  filesOpenUserVisualDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  filesSaveMemoryArchive: (payload: { kind?: string; data?: unknown }) => Promise<{
    ok: boolean
    filePath?: string
    rel?: string
    error?: string
  }>
  filesLoadMemoryArchive: (kind?: string) => Promise<{ ok: boolean; data?: unknown; filePath?: string; error?: string }>
  filesOpenMemoryArchiveDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  filesSaveChatAttachment: (payload: {
    fileName?: string
    base64?: string
    text?: string
    kind?: 'user' | 'context' | 'legacy'
  }) => Promise<{ ok: boolean; filePath?: string; dir?: string; kind?: string; error?: string }>
  filesOpenChatAttachmentsDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  filesOpenUserUploadsDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  filesOpenAppContextDir: () => Promise<{ ok: boolean; path?: string; error?: string }>
  ollamaStatus: (baseUrl?: string) => Promise<OllamaStatus>
  /** Scan ~/.ollama + LM Studio folders even if servers are down */
  localFetch: (
    url: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number }
  ) => Promise<{
    ok: boolean
    status: number
    statusText: string
    headers: Record<string, string>
    bodyText: string
    error?: string
  }>
  /** SSE/stream proxy via main (progressive local chat) */
  localFetchStream: (
    url: string,
    init: {
      method?: string
      headers?: Record<string, string>
      body?: string
      timeoutMs?: number
      streamId: string
    },
    onChunk: (ev: { streamId: string; text?: string; done?: boolean; error?: string }) => void
  ) => Promise<{
    ok: boolean
    status: number
    statusText: string
    headers: Record<string, string>
    bodyText: string
    error?: string
  }>
  discoverLocalModelsLive: (opts?: {
    ollamaBaseUrl?: string
    openAIBaseUrl?: string
    ramGB?: number
  }) => Promise<{
    models: Array<{
      id: string
      name: string
      source: string
      sizeHint?: string
      recommended?: boolean
      baseUrl?: string
      paramsB?: number
    }>
    ollama: boolean
    openAI: null | { baseUrl: string; label: string }
    recommended?: { id: string; name: string; source: string }
    diskCount?: number
    lmStudio?: {
      ok: boolean
      port?: number
      baseUrl?: string
      message: string
    }
  }>
  modelsGetLayerPaths: () => Promise<{
    ok: boolean
    layers?: Array<{
      layer: string
      path: string
      exists: boolean
      note: string
      pendingSetup?: boolean
    }>
    error?: string
  }>
  modelsOpenLayerFolder: (
    layer: 'ollama' | 'lmstudio' | 'forge' | 'music'
  ) => Promise<{ ok: boolean; path?: string; note?: string; error?: string }>
  scanLocalModels: () => Promise<{
    ok: boolean
    error?: string
    models?: Array<{
      id: string
      name: string
      source: 'ollama-disk' | 'lmstudio-disk'
      path?: string
      sizeBytes?: number
    }>
    scannedRoots?: string[]
  }>
  ollamaStart: (baseUrl?: string) => Promise<{ ok: boolean; alreadyRunning?: boolean; message: string; pid?: number }>
  ollamaPull: (
    model: string,
    baseUrl?: string
  ) => Promise<{ ok: boolean; error?: string; cancelled?: boolean }>
  sdEnsureWorkspace: () => Promise<{ root: string; modelsDir: string; created: boolean }>
  sdOpenWorkspace: () => Promise<boolean | { ok?: boolean; path?: string; kind?: string; fileCount?: number; error?: string }>
  sdListCheckpoints: () => Promise<string[]>
  sdSearchHuggingFace: (query: string, limit?: number) => Promise<{
    ok: boolean
    error?: string
    results: Array<{
      id: string
      label: string
      repo: string
      downloads: number
      likes: number
      tags: string[]
      pageUrl: string
      filesUrl: string
    }>
  }>
  sdListWeights: () => Promise<{
    ok: boolean
    weights?: Array<{
      filename: string
      path: string
      sizeBytes: number
      kind: string
      family: string
      likelySdxl: boolean
      location: string
    }>
    error?: string
  }>
  sdListCheckpointsCatalog: () => Promise<{
    ok: boolean
    models: Array<{
      id: string
      filename: string
      label: string
      approxGB: number
      safety: string
      notes: string
    }>
    error?: string
  }>
  sdDiscardJob: (modelId: string) => Promise<{ ok: boolean; error?: string }>
  sdListInstalled: () => Promise<{
    ok: boolean
    models: Array<{ id: string; filename: string; path: string; sizeBytes: number }>
    error?: string
  }>
  sdListRecovery: () => Promise<{
    ok: boolean
    jobs: Array<{
      id: string
      label: string
      dest: string
      status: string
      received: number
      total: number | null
      pct: number
      updatedAt: string
      error?: string
    }>
    error?: string
  }>
  sdPauseDownload: () => Promise<{ ok: boolean }>
  sdDownloadCheckpoint: (
    modelId?: string
  ) => Promise<{ ok: true; path: string; id?: string } | { ok: false; error: string }>
  onSdDownloadProgress: (
    cb: (p: { modelId?: string; pct: number; received: number; total: number | null }) => void
  ) => () => void
  ollamaListPullJobs: () => Promise<{ ok: boolean; jobs?: Array<{ model: string; status: string; error?: string; progress?: number }> }>
  ollamaPullCancel: (model?: string) => Promise<{ ok: boolean }>
  ollamaDelete: (
    model: string,
    baseUrl?: string
  ) => Promise<{ ok: boolean; error?: string }>
  onOllamaPullProgress: (cb: (p: OllamaPullProgress) => void) => () => void
  imageGenerate: (payload: ImageGeneratePayload) => Promise<ImageGenerateResult>
  imageCloudflareProbe: (accountId?: string) => Promise<{ ok: boolean; latencyMs?: number; error?: string }>
  onImageGenerateProgress: (
    cb: (p: { jobId: string; phase: string; pct: number; detail?: string }) => void
  ) => () => void
  imageCancel: (jobId?: string) => Promise<{ ok: boolean; interrupted?: boolean }>
  imageForceUnlock: () => Promise<{ ok: boolean }>
  imageA1111Health: (baseUrl?: string) => Promise<{ ok: boolean; latencyMs?: number; error?: string; modelsCount?: number }>
  imageControlNetModels: (baseUrl?: string) => Promise<{
    ok: boolean
    models: string[]
    error?: string
  }>
  imageA1111Models: (baseUrl?: string) => Promise<{
    ok: boolean
    error?: string
    models: A1111ModelInfo[]
    current?: string
  }>
  imageCleanup: (maxAgeDays?: number) => Promise<{ ok: boolean; removed: number; error?: string }>
  imageGetFolder: () => Promise<{ ok: boolean; path?: string; error?: string }>
  imageOpenFolder: () => Promise<{ ok: boolean; path?: string; error?: string }>
  imageShowInFolder: (filePath?: string) => Promise<{ ok: boolean; path?: string; error?: string }>

  machineEnsureProfile: () => Promise<{
    profile: unknown
    drives: unknown[]
    created: boolean
    forgePresent: boolean
  }>
  machineGetProfile: () => Promise<unknown>
  machineListDrives: () => Promise<unknown[]>
  machineSetDataRoot: (root: string, lock?: boolean) => Promise<{ profile: unknown; forgePresent: boolean }>
  machineOpenDataRoot: () => Promise<{ ok: boolean; path: string }>
  machineClearProfile: () => Promise<{ ok: boolean }>
  machinePrepareDataRoot: () => Promise<{
    profile: unknown
    drives: unknown[]
    created: boolean
    workspace: unknown
    forgePresent: boolean
  }>

  activityOpenWindow: (kind: 'adventure' | 'chess') => Promise<{ ok: boolean; id?: string; error?: string }>
  onActivityWindowClosed: (cb: (p: { kind: string; id: string }) => void) => () => void
  activityCloseWindow: (id: string) => Promise<{ ok: boolean }>
  activityCloseAllWindows: () => Promise<{ ok: boolean; closed: number }>
  forgeExtensionsStatus: () => Promise<unknown>
  forgeEnsureControlNet: () => Promise<{ ok: boolean; dir: string; error?: string }>
  forgeInstallFaceId: () => Promise<{
    ok: boolean
    installed: string[]
    error?: string
    dir?: string
  }>
  forgeHasFaceId: () => Promise<{
    ok: boolean
    hasFaceId: boolean
    controlNetModels?: string[]
    dir?: string
  }>
  onForgeFaceIdProgress: (cb: (p: { detail: string; pct?: number }) => void) => () => void
  catalogScanLocalModels: (force?: boolean) => Promise<{
    ok: boolean
    count: number
    fromCache: boolean
    rows: unknown[]
    error?: string
  }>
  catalogListModelScores: () => Promise<{
    ok: boolean
    rows: unknown[]
    lastScanAt?: number
    dbPath?: string
    error?: string
  }>
  catalogPickModel: (task?: string) => Promise<{ ok: boolean; pick: unknown; error?: string }>
  forgeInstallControlNetModels: () => Promise<{ ok: boolean; installed: string[]; error?: string }>
  onForgeCnProgress: (cb: (p: { msg: string; pct?: number }) => void) => () => void
  forgeInstall: () => Promise<
    | { ok: true; forgeRoot: string; launcher: string; profile: unknown }
    | { ok: false; error: string; cancelled?: boolean }
  >
  forgeCancelInstall: (wipe?: boolean) => Promise<{ ok: boolean }>
  forgePauseInstall: () => Promise<{ ok: boolean }>
  forgeDownloadJob: () => Promise<{
    id: string
    url: string
    dest: string
    received: number
    total: number | null
    status: string
    label?: string
  } | null>
  forgeListRecovery: () => Promise<
    Array<{
      id: string
      received: number
      total: number | null
      status: string
      label?: string
      dest: string
    }>
  >
  forgeOpenFolder: () => Promise<{ ok: boolean; path: string }>
  forgePackInfo: () => Promise<{ id: string; filename: string; url: string; approxGB: number; label: string }>
  onForgeBootProgress: (
    cb: (p: {
      state: string
      message: string
      bootProgress?: number
      lastLogLine?: string
      elapsedMs?: number
      baseUrl?: string | null
      port?: number | null
    }) => void
  ) => () => void
  onForgeInstallProgress: (
    cb: (p: {
      phase: string
      pct: number
      message: string
      received?: number
      total?: number | null
    }) => void
  ) => () => void

  unloadLocalModels: (opts?: {
    unloadAll?: boolean
    minSizeGB?: number
    ollamaBaseUrl?: string
  }) => Promise<{
    ok: boolean
    unloaded: string[]
    failed: Array<{ model: string; error: string }>
    skipped: string[]
    freedEstimateGB: number
    detail: string
  }>
  forgeStart: (preferredPort?: number) => Promise<{
    state: string
    port: number | null
    baseUrl: string | null
    pid: number | null
    forgeRoot: string | null
    message: string
    bootProgress?: number
    lastLogLine?: string
    elapsedMs?: number
  }>
  forgeStop: () => Promise<{
    state: string
    port: number | null
    baseUrl: string | null
    message: string
  }>
  forgeLogTail: () => Promise<{ lines: string[]; path: string | null }>
  onForgeLogLine: (cb: (p: { line: string; tail: string[] }) => void) => () => void
  musicEnsureWorkspace: () => Promise<{ ok: boolean; musicRoot?: string; error?: string }>
  musicStatus: () => Promise<Record<string, unknown>>
  musicAnalyze: () => Promise<Record<string, unknown>>
  musicInstall: (opts?: { forceAce?: boolean; forceYue?: boolean }) => Promise<Record<string, unknown>>
  musicInstallCancel: () => Promise<{ ok: boolean }>
  musicSetup: () => Promise<Record<string, unknown>>
  musicStart: (preferredPort?: number) => Promise<Record<string, unknown>>
  musicStop: () => Promise<Record<string, unknown>>
  musicRuntimeStatus: () => Promise<Record<string, unknown>>
  musicEnsureReady: (preferredPort?: number) => Promise<Record<string, unknown>>
  musicGenerate: (req: {
    prompt: string
    lyrics?: string
    durationSec?: number
    vocalLanguage?: string
  }) => Promise<{ ok: boolean; path?: string; audioPath?: string; error?: string; taskId?: string }>
  onMusicRuntime: (cb: (s: Record<string, unknown>) => void) => () => void
  musicLogTail: () => Promise<{ lines: string[]; path: string | null }>
  onMusicLogLine: (cb: (p: { line: string; tail: string[] }) => void) => () => void

  onMusicInstallProgress: (
    cb: (p: {
      backend: string
      phase: string
      pct: number
      message: string
      received?: number
      total?: number | null
    }) => void
  ) => () => void
  forgeStatus: () => Promise<{
    state: string
    port: number | null
    baseUrl: string | null
    pid?: number | null
    bootProgress?: number
    lastLogLine?: string
    elapsedMs?: number
    message: string
  }>
  forgeRefreshHealth: () => Promise<{
    state: string
    port: number | null
    baseUrl: string | null
    message: string
  }>
  gitStatus: () => Promise<{
    ok: boolean
    repoRoot?: string
    branch?: string
    remoteUrl?: string
    dirty?: boolean
    ahead?: number
    behind?: number
    staged?: number
    unstaged?: number
    untracked?: number
    userName?: string
    userEmail?: string
    sshCommand?: string
    lastError?: string
  }>
  gitListKeys: () => Promise<Array<{ name: string; path: string }>>
  gitApplyIdentity: (identity: {
    label: string
    keyPath: string
    userName?: string
    userEmail?: string
    hostAlias?: string
  }) => Promise<{ ok: boolean; steps: string[]; error?: string; stdout?: string }>
  gitSavedIdentity: () => Promise<{
    label?: string
    keyPath?: string
    userName?: string
    userEmail?: string
    hostAlias?: string
  } | null>
  gitAdd: () => Promise<{ ok: boolean; error?: string }>
  gitCommit: (message?: string) => Promise<{ ok: boolean; error?: string }>
  gitPush: (force?: boolean) => Promise<{ ok: boolean; error?: string }>
  gitSync: (
    message?: string,
    force?: boolean
  ) => Promise<{ ok: boolean; steps?: string[]; error?: string; stdout?: string; stderr?: string }>
  gitTestAuth: () => Promise<{ ok: boolean; error?: string; stdout?: string }>
  forgePickPort: (preferred?: number) => Promise<{
    ok: boolean
    port?: number
    error?: string
    candidates: number[]
  }>

  sdSyncCheckpointsToForge: () => Promise<{
    ok: boolean
    copied: string[]
    skipped: string[]
    forgeModelsDir: string | null
    error?: string
  }>
  imageEnsureLocalPipeline: (preferredPort?: number) => Promise<{
    ok: boolean
    baseUrl: string | null
    port: number | null
    modelsCount: number
    synced: { copied: string[]; skipped: string[] }
    message: string
  }>
  voiceSpeak: (req: { text: string; voiceId?: string }) => Promise<{
    ok: boolean
    audioPath?: string
    voiceId?: string
    error?: string
    chars?: number
  }>
  voiceStop: () => Promise<{ ok: boolean; error?: string }>
  voiceList: () => Promise<{
    ok: boolean
    voices: Array<{ id: string; label: string; locale: string; gender: string; region: string }>
  }>
  voiceStatus: () => Promise<{
    ok: boolean
    engine: string
    defaultVoice: string
    edgeTtsReady: boolean | null
    message: string
  }>
  voiceEnsure: () => Promise<{
    ok: boolean
    python?: string
    error?: string
    installed?: boolean
    messages?: string[]
  }>
  voiceGetLog: () => Promise<{ ok: boolean; lines: string[]; error?: string }>
  onVoiceLogLine: (cb: (p: { line: string; tail: string[] }) => void) => () => void
  platform: NodeJS.Platform
}


const api: KawaiiAPI = {
  pluginsCatalog: () => ipcRenderer.invoke('plugins:catalog'),
  pluginsRun: (payload) => ipcRenderer.invoke('plugins:run', payload),
  pluginsRoots: () => ipcRenderer.invoke('plugins:roots'),
  pluginsList: () => ipcRenderer.invoke('plugins:list'),
  webSearch: (query, maxResults = 5, opts) =>
    ipcRenderer.invoke('web:search', query, maxResults, opts),
  getCloudApiKey: () => ipcRenderer.invoke('secrets:getCloudApiKey'),
  setCloudApiKey: (key) => ipcRenderer.invoke('secrets:setCloudApiKey', key),
  getProviderKey: (providerId) =>
    ipcRenderer.invoke('secrets:getProviderKey', providerId),
  setProviderKey: (providerId, key) =>
    ipcRenderer.invoke('secrets:setProviderKey', providerId, key),
  getAllProviderKeys: () => ipcRenderer.invoke('secrets:getAllProviderKeys'),
  updateStatus: () => ipcRenderer.invoke('update:status'),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateInstall: () => ipcRenderer.invoke('update:install'),
  getVersion: () => ipcRenderer.invoke('app:version'),
  agendaSetSnapshot: (payload) => ipcRenderer.invoke('agenda:setSnapshot', payload),
  agendaGetSnapshot: () => ipcRenderer.invoke('agenda:getSnapshot'),
  onAgendaSync: (cb: (payload: unknown) => void) => {
    const handler = (_: unknown, payload: unknown) => cb(payload)
    ipcRenderer.on('agenda:sync-result', handler)
    return () => {
      ipcRenderer.removeListener('agenda:sync-result', handler)
    }
  },
  onAgendaDue: (cb) => {
    const handler = (_: unknown, payload: unknown) => cb(payload)
    ipcRenderer.on('agenda:due', handler)
    return () => {
      ipcRenderer.removeListener('agenda:due', handler)
    }
  },
  onOpenChat: (cb) => {
    const handler = (_: unknown, payload: unknown) => {
      try {
        cb(payload)
      } catch {
        /* */
      }
    }
    ipcRenderer.on('app:open-chat', handler)
    return () => {
      ipcRenderer.removeListener('app:open-chat', handler)
    }
  },
  notify: (payload) => ipcRenderer.invoke('app:notify', payload),
  getRuntimeMode: () => ipcRenderer.invoke('app:runtimeMode'),
  getHardwareProfile: () => ipcRenderer.invoke('system:hardwareProfile'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  filesToDataUrl: (filePath: string) => ipcRenderer.invoke('files:toDataUrl', filePath),
  filesReadTextPath: (filePath: string) => ipcRenderer.invoke('files:readTextPath', filePath),
  filesSaveChatBody: (payload) => ipcRenderer.invoke('files:saveChatBody', payload),
  filesListChatBodies: () => ipcRenderer.invoke('files:listChatBodies'),
  filesReadChatBodyPath: (filePath) => ipcRenderer.invoke('files:readChatBodyPath', filePath),
  filesReadChatBody: (conversationId) => ipcRenderer.invoke('files:readChatBody', conversationId),
  filesListLibrary: (options) => ipcRenderer.invoke('files:listLibrary', options),
  filesShowInFolder: (filePath: string) => ipcRenderer.invoke('files:showInFolder', filePath),
  filesEnsureDocExtract: (payload) =>
    ipcRenderer.invoke('files:ensureDocExtract', payload),
  filesExtractText: (payload) => ipcRenderer.invoke('files:extractText', payload),
  diagnosticsClearExports: () => ipcRenderer.invoke('diagnostics:clearExports'),
  diagnosticsListPaths: () => ipcRenderer.invoke('diagnostics:listPaths'),
  diagnosticsWriteTextFile: (payload) =>
    ipcRenderer.invoke('diagnostics:writeTextFile', payload),
  localRuntimeLogAppend: (entry) =>
    ipcRenderer.invoke('diagnostics:appendLocalRuntimeLog', entry),
  localRuntimeLogRead: () => ipcRenderer.invoke('diagnostics:readLocalRuntimeLog'),
  initiativeSchedulerStateLoad: () => ipcRenderer.invoke('initiative-state:load'),
  initiativeSchedulerStateSave: (state) => ipcRenderer.invoke('initiative-state:save', state),
  filesOpenPath: (filePath: string) => ipcRenderer.invoke('files:openPath', filePath),
  filesListKnownDirs: () => ipcRenderer.invoke('files:listKnownDirs'),
  filesListWardrobe: () => ipcRenderer.invoke('files:listWardrobe'),
  filesDescribePath: (filePath: string) => ipcRenderer.invoke('files:describePath', filePath),
  filesClassifyPath: (filePath: string) => ipcRenderer.invoke('files:classifyPath', filePath),
  filesIssueMutationTicket: (payload) => ipcRenderer.invoke('files:issueMutationTicket', payload),
  filesMutatePath: (payload) => ipcRenderer.invoke('files:mutatePath', payload),
  filesReadDataUrl: (filePath: string) => ipcRenderer.invoke('files:readDataUrl', filePath),
  memoryWriteLogAppend: (entry: Record<string, unknown>) =>
    ipcRenderer.invoke('memory:appendWriteLog', entry),
  filesReadTextFileAllowed: (payload) => ipcRenderer.invoke('files:readTextFileAllowed', payload),
  filesWriteTextFileAllowed: (payload) => ipcRenderer.invoke('files:writeTextFileAllowed', payload),
  filesBackupWardrobeFile: (filePath) => ipcRenderer.invoke('files:backupWardrobeFile', filePath),
  filesToDataUrlFromWardrobeBackup: (originalPath) =>
    ipcRenderer.invoke('files:toDataUrlFromWardrobeBackup', originalPath),
  filesSaveWardrobeImage: (payload) => ipcRenderer.invoke('files:saveWardrobeImage', payload),
  filesOpenWardrobeDir: () => ipcRenderer.invoke('files:openWardrobeDir'),
  filesDeleteWardrobeImage: (filePath) => ipcRenderer.invoke('files:deleteWardrobeImage', filePath),
  filesSaveCharacterIdentity: (payload: {
    visualDescription?: string
    visualFromAvatar?: boolean
    name?: string
    updatedAt?: number
  }) => ipcRenderer.invoke('files:saveCharacterIdentity', payload),
  filesLoadCharacterIdentity: () => ipcRenderer.invoke('files:loadCharacterIdentity'),
  filesSaveUserVisualImage: (payload) => ipcRenderer.invoke('files:saveUserVisualImage', payload),
  filesOpenUserVisualDir: () => ipcRenderer.invoke('files:openUserVisualDir'),
  filesSaveMemoryArchive: (payload: { kind?: string; data?: unknown }) =>
    ipcRenderer.invoke('files:saveMemoryArchive', payload),
  filesLoadMemoryArchive: (kind?: string) => ipcRenderer.invoke('files:loadMemoryArchive', kind),
  filesOpenMemoryArchiveDir: () => ipcRenderer.invoke('files:openMemoryArchiveDir'),
  filesSaveChatAttachment: (payload) => ipcRenderer.invoke('files:saveChatAttachment', payload),
  filesOpenChatAttachmentsDir: () => ipcRenderer.invoke('files:openChatAttachmentsDir'),
  filesOpenUserUploadsDir: () => ipcRenderer.invoke('files:openUserUploadsDir'),
  filesOpenAppContextDir: () => ipcRenderer.invoke('files:openAppContextDir'),
  pythonRunToolScript: (payload: { script?: string; args?: string[]; timeoutMs?: number }) =>
    ipcRenderer.invoke('python:runToolScript', payload),
  ollamaStatus: (baseUrl) => ipcRenderer.invoke('ollama:status', baseUrl),
  localFetch: (url, init) => ipcRenderer.invoke('net:localFetch', url, init),
  localFetchStream: (url, init, onChunk) => {
    const streamId = init.streamId
    const handler = (
      _e: unknown,
      payload: { streamId: string; text?: string; done?: boolean; error?: string }
    ) => {
      if (!payload || payload.streamId !== streamId) return
      try {
        onChunk(payload)
      } catch {
        /* */
      }
    }
    ipcRenderer.on('net:localStreamChunk', handler)
    return ipcRenderer
      .invoke('net:localFetchStream', url, init)
      .finally(() => {
        ipcRenderer.removeListener('net:localStreamChunk', handler)
      }) as Promise<{
      ok: boolean
      status: number
      statusText: string
      headers: Record<string, string>
      bodyText: string
      error?: string
    }>
  },
  discoverLocalModelsLive: (opts) => ipcRenderer.invoke('models:discoverLive', opts),
  scanLocalModels: () => ipcRenderer.invoke('models:scanLocalDisk'),
  modelsGetLayerPaths: () => ipcRenderer.invoke('models:getLayerPaths'),
  modelsOpenLayerFolder: (layer) =>
    ipcRenderer.invoke('models:openLayerFolder', layer),
  ollamaStart: (baseUrl) => ipcRenderer.invoke('ollama:start', baseUrl),
  ollamaPull: (model, baseUrl) =>
    ipcRenderer.invoke('ollama:pull', { model, baseUrl }),
  sdEnsureWorkspace: () => ipcRenderer.invoke('sd:ensureWorkspace'),
  sdOpenWorkspace: () => ipcRenderer.invoke('sd:openWorkspace'),
  sdListCheckpoints: () => ipcRenderer.invoke('sd:listCheckpoints'),
  sdSearchHuggingFace: (query: string, limit?: number) =>
    ipcRenderer.invoke('sd:searchHuggingFace', query, limit),
  sdListWeights: () => ipcRenderer.invoke('sd:listWeights'),
  sdListCheckpointsCatalog: () => ipcRenderer.invoke('sd:listCheckpointsCatalog'),
  sdListInstalled: () => ipcRenderer.invoke('sd:listInstalled'),
  sdDiscardJob: (modelId: string) => ipcRenderer.invoke('sd:discardJob', modelId),
  sdListRecovery: () => ipcRenderer.invoke('sd:listRecovery'),
  sdPauseDownload: () => ipcRenderer.invoke('sd:pauseDownload'),
  sdDownloadCheckpoint: (modelId?: string) =>
    ipcRenderer.invoke('sd:downloadCheckpoint', modelId),
  onSdDownloadProgress: (cb) => {
    const listener = (_: unknown, p: { modelId?: string; pct: number; received: number; total: number | null }) =>
      cb(p)
    ipcRenderer.on('sd:download-progress', listener)
    return () => ipcRenderer.removeListener('sd:download-progress', listener)
  },
  ollamaListPullJobs: () => ipcRenderer.invoke('ollama:list-pull-jobs'),
  ollamaPullCancel: (model) => ipcRenderer.invoke('ollama:pull-cancel', model),
  ollamaDelete: (model, baseUrl) =>
    ipcRenderer.invoke('ollama:delete', { model, baseUrl }),
  onOllamaPullProgress: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, data: OllamaPullProgress) =>
      cb(data)
    ipcRenderer.on('ollama:pull-progress', listener)
    return () => ipcRenderer.removeListener('ollama:pull-progress', listener)
  },
  imageGenerate: (payload) => ipcRenderer.invoke('image:generate', payload),
  imageCloudflareProbe: (accountId?: string) =>
    ipcRenderer.invoke('image:cloudflareProbe', accountId),
  onImageGenerateProgress: (cb) => {
    const listener = (
      _e: unknown,
      p: { jobId: string; phase: string; pct: number; detail?: string }
    ) => cb(p)
    ipcRenderer.on('image:generate-progress', listener)
    return () => ipcRenderer.removeListener('image:generate-progress', listener)
  },
  imageCancel: (jobId) => ipcRenderer.invoke('image:cancel', jobId),
  imageForceUnlock: () => ipcRenderer.invoke('image:forceUnlock'),
  imageA1111Health: (baseUrl) => ipcRenderer.invoke('image:a1111Health', baseUrl),
  imageControlNetModels: (baseUrl) =>
    ipcRenderer.invoke('image:controlNetModels', baseUrl),
  imageA1111Models: (baseUrl) => ipcRenderer.invoke('image:a1111Models', baseUrl),
  imageCleanup: (maxAgeDays) => ipcRenderer.invoke('image:cleanup', maxAgeDays),
  imageGetFolder: () => ipcRenderer.invoke('image:getFolder'),
  imageOpenFolder: () => ipcRenderer.invoke('image:openFolder'),
  imageShowInFolder: (filePath?: string) =>
    ipcRenderer.invoke('image:showInFolder', filePath),
  
  machineEnsureProfile: () => ipcRenderer.invoke('machine:ensureProfile'),
  machineGetProfile: () => ipcRenderer.invoke('machine:getProfile'),
  machineListDrives: () => ipcRenderer.invoke('machine:listDrives'),
  machineSetDataRoot: (root: string, lock?: boolean) =>
    ipcRenderer.invoke('machine:setDataRoot', root, lock),
  machineOpenDataRoot: () => ipcRenderer.invoke('machine:openDataRoot'),
  machineClearProfile: () => ipcRenderer.invoke('machine:clearProfile'),
  machinePrepareDataRoot: () => ipcRenderer.invoke('machine:prepareDataRoot'),

  activityOpenWindow: (kind: 'adventure' | 'chess') =>
    ipcRenderer.invoke('activity:openWindow', kind),
  onActivityWindowClosed: (cb: (p: { kind: string; id: string }) => void) => {
    const listener = (_e: unknown, p: { kind: string; id: string }) => cb(p)
    ipcRenderer.on('activity:window-closed', listener)
    return () => ipcRenderer.removeListener('activity:window-closed', listener)
  },
  activityCloseWindow: (id: string) => ipcRenderer.invoke('activity:closeWindow', id),
  activityCloseAllWindows: () => ipcRenderer.invoke('activity:closeAllWindows'),
  forgeExtensionsStatus: () => ipcRenderer.invoke('forge:extensionsStatus'),
  forgeEnsureControlNet: () => ipcRenderer.invoke('forge:ensureControlNet'),
  forgeInstallFaceId: () => ipcRenderer.invoke('forge:installFaceId'),
  forgeHasFaceId: () => ipcRenderer.invoke('forge:hasFaceId'),
  onForgeFaceIdProgress: (cb) => {
    const listener = (_e: unknown, p: { detail: string; pct?: number }) => cb(p)
    ipcRenderer.on('forge:faceid-progress', listener)
    return () => ipcRenderer.removeListener('forge:faceid-progress', listener)
  },
  catalogScanLocalModels: (force?: boolean) =>
    ipcRenderer.invoke('catalog:scanLocalModels', force),
  catalogListModelScores: () => ipcRenderer.invoke('catalog:listModelScores'),
  catalogPickModel: (task?: string) => ipcRenderer.invoke('catalog:pickModel', task),
  forgeInstallControlNetModels: () => ipcRenderer.invoke('forge:installControlNetModels'),
  onForgeCnProgress: (cb: (p: { msg: string; pct?: number }) => void) => {
    const listener = (_e: unknown, p: { msg: string; pct?: number }) => cb(p)
    ipcRenderer.on('forge:cn-progress', listener)
    return () => ipcRenderer.removeListener('forge:cn-progress', listener)
  },
  forgeInstall: () => ipcRenderer.invoke('forge:install'),
  forgeCancelInstall: (wipe?: boolean) => ipcRenderer.invoke('forge:cancelInstall', wipe),
  forgePauseInstall: () => ipcRenderer.invoke('forge:pauseInstall'),
  forgeDownloadJob: () => ipcRenderer.invoke('forge:downloadJob'),
  forgeListRecovery: () => ipcRenderer.invoke('forge:listRecovery'),
  forgeOpenFolder: () => ipcRenderer.invoke('forge:openFolder'),
  forgePackInfo: () => ipcRenderer.invoke('forge:packInfo'),
  onForgeBootProgress: (cb) => {
    const listener = (_e: unknown, p: {
      state: string
      message: string
      bootProgress?: number
      lastLogLine?: string
      elapsedMs?: number
      baseUrl?: string | null
      port?: number | null
    }) => cb(p)
    ipcRenderer.on('forge:boot-progress', listener)
    return () => ipcRenderer.removeListener('forge:boot-progress', listener)
  },
  onForgeInstallProgress: (cb) => {
    const listener = (
      _: unknown,
      p: {
        phase: string
        pct: number
        message: string
        received?: number
        total?: number | null
      }
    ) => cb(p)
    ipcRenderer.on('forge:install-progress', listener)
    return () => ipcRenderer.removeListener('forge:install-progress', listener)
  },

  /** R2 — free Ollama VRAM before Forge / heavy layers */
  unloadLocalModels: (opts?: {
    unloadAll?: boolean
    minSizeGB?: number
    ollamaBaseUrl?: string
  }) => ipcRenderer.invoke('models:unloadLocal', opts),

  forgeStart: (preferredPort?: number) => ipcRenderer.invoke('forge:start', preferredPort),
  forgeStop: () => ipcRenderer.invoke('forge:stop'),
  forgeLogTail: () => ipcRenderer.invoke('forge:logTail'),
  onForgeLogLine: (cb) => {
    const listener = (_e: unknown, p: { line: string; tail: string[] }) => cb(p)
    ipcRenderer.on('forge:log-line', listener)
    return () => ipcRenderer.removeListener('forge:log-line', listener)
  },
  forgeStatus: () => ipcRenderer.invoke('forge:status'),
  forgeRefreshHealth: () => ipcRenderer.invoke('forge:refreshHealth'),
  forgePickPort: (preferred?: number) => ipcRenderer.invoke('forge:pickPort', preferred),

  sdSyncCheckpointsToForge: () => ipcRenderer.invoke('sd:syncCheckpointsToForge'),
  imageEnsureLocalPipeline: (preferredPort?: number) =>
    ipcRenderer.invoke('image:ensureLocalPipeline', preferredPort),
  gitStatus: () => ipcRenderer.invoke('git:status'),
  gitListKeys: () => ipcRenderer.invoke('git:listKeys'),
  gitApplyIdentity: (identity: {
    label: string
    keyPath: string
    userName?: string
    userEmail?: string
    hostAlias?: string
  }) => ipcRenderer.invoke('git:applyIdentity', identity),
  gitSavedIdentity: () => ipcRenderer.invoke('git:savedIdentity'),
  gitAdd: () => ipcRenderer.invoke('git:add'),
  gitCommit: (message?: string) => ipcRenderer.invoke('git:commit', message),
  gitPush: (force?: boolean) => ipcRenderer.invoke('git:push', force),
  gitSync: (message?: string, force?: boolean) => ipcRenderer.invoke('git:sync', message, force),
  gitTestAuth: () => ipcRenderer.invoke('git:testAuth'),
  musicEnsureWorkspace: () => ipcRenderer.invoke('music:ensureWorkspace'),
  musicStatus: () => ipcRenderer.invoke('music:status'),
  musicAnalyze: () => ipcRenderer.invoke('music:analyze'),
  musicInstall: (opts?: { forceAce?: boolean; forceYue?: boolean }) =>
    ipcRenderer.invoke('music:install', opts),
  musicInstallCancel: () => ipcRenderer.invoke('music:installCancel'),
  musicSetup: () => ipcRenderer.invoke('music:setup'),
  musicStart: (preferredPort?: number) => ipcRenderer.invoke('music:start', preferredPort),
  musicStop: () => ipcRenderer.invoke('music:stop'),
  musicRuntimeStatus: () => ipcRenderer.invoke('music:runtimeStatus'),
  musicEnsureReady: (preferredPort?: number) =>
    ipcRenderer.invoke('music:ensureReady', preferredPort),
  musicGenerate: (req: {
    prompt: string
    lyrics?: string
    durationSec?: number
    vocalLanguage?: string
  }) => ipcRenderer.invoke('music:generate', req),
  onMusicRuntime: (cb: (s: Record<string, unknown>) => void) => {
    const listener = (_e: unknown, s: Record<string, unknown>) => cb(s)
    ipcRenderer.on('music:runtime', listener)
    return () => ipcRenderer.removeListener('music:runtime', listener)
  },
  musicLogTail: () => ipcRenderer.invoke('music:logTail'),
  onMusicLogLine: (cb: (p: { line: string; tail: string[] }) => void) => {
    const listener = (_e: unknown, p: { line: string; tail: string[] }) => cb(p)
    ipcRenderer.on('music:log-line', listener)
    return () => ipcRenderer.removeListener('music:log-line', listener)
  },

  onMusicInstallProgress: (cb: (p: {
    backend: string
    phase: string
    pct: number
    message: string
    received?: number
    total?: number | null
  }) => void) => {
    const listener = (_e: unknown, p: {
      backend: string
      phase: string
      pct: number
      message: string
      received?: number
      total?: number | null
    }) => cb(p)
    ipcRenderer.on('music:install-progress', listener)
    return () => ipcRenderer.removeListener('music:install-progress', listener)
  },
  voiceSpeak: (req: { text: string; voiceId?: string }) =>
    ipcRenderer.invoke('voice:speak', req),
  voiceStop: () => ipcRenderer.invoke('voice:stop'),
  voiceList: () => ipcRenderer.invoke('voice:list'),
  voiceStatus: () => ipcRenderer.invoke('voice:status'),
  voiceEnsure: () => ipcRenderer.invoke('voice:ensure'),
  voiceGetLog: () => ipcRenderer.invoke('voice:getLog'),
  onVoiceLogLine: (cb: (p: { line: string; tail: string[] }) => void) => {
    const listener = (_e: unknown, p: { line: string; tail: string[] }) => cb(p)
    ipcRenderer.on('voice:log-line', listener)
    return () => { ipcRenderer.removeListener('voice:log-line', listener) }
  },
  layersPrepare: (target: 'none' | 'image' | 'music', reason?: string) =>
    ipcRenderer.invoke('layers:prepare', target, reason),
  layersActive: () =>
    ipcRenderer.invoke('layers:active') as Promise<{
      active: string
      last: { phase: string; target: string; message: string; ms?: number } | null
    }>,
  onLayersSchedule: (
    cb: (ev: {
      phase: string
      target: string
      released?: string
      message: string
      ms?: number
    }) => void
  ) => {
    const listener = (_e: unknown, ev: {
      phase: string
      target: string
      released?: string
      message: string
      ms?: number
    }) => cb(ev)
    ipcRenderer.on('layers:schedule', listener)
    return () => ipcRenderer.removeListener('layers:schedule', listener)
  },
  backupExportFull: (payload: {
    settings?: unknown
    character?: unknown
    chats?: unknown
    memory?: unknown
    primary?: { chatPrimaryPath?: string }
    appVersion?: string
    openAfter?: boolean
  }) =>
    ipcRenderer.invoke('backup:exportFull', payload) as Promise<{
      ok: boolean
      path?: string
      wardrobeFiles?: number
      error?: string
    }>,
  backupImportFull: (dirPath?: string) =>
    ipcRenderer.invoke('backup:importFull', dirPath) as Promise<{
      ok: boolean
      path?: string
      error?: string
      settings?: unknown
      character?: unknown
      chats?: unknown
      memory?: unknown
      primary?: { chatPrimaryPath?: string }
      wardrobeCopied?: number
    }>,
  backupOpenBackupsDir: () =>
    ipcRenderer.invoke('backup:openBackupsDir') as Promise<{ ok: boolean; path?: string; error?: string }>,
  platform: process.platform
}

contextBridge.exposeInMainWorld('kawaii', api)

declare global {
  interface Window {
    kawaii: KawaiiAPI
  }
}
