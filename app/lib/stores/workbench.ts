/**
 * Workbench Store
 * Simplified version without WebContainer dependencies
 */

import { atom, map, type MapStore, type ReadableAtom, type WritableAtom } from 'nanostores';
import type { EditorDocument, ScrollPosition } from '~/components/editor/codemirror/CodeMirrorEditor';
import { ActionRunner } from '~/lib/runtime/action-runner';
import type { ActionCallbackData, ArtifactCallbackData } from '~/lib/runtime/message-parser';
import { unreachable } from '~/utils/unreachable';
import { EditorStore } from './editor';
import { filesStore, type FileMap } from './files';
import { cloudStore } from './cloud';
import { currentProjectId } from '~/lib/persistence/useChatHistory';

export interface ArtifactState {
  id: string;
  title: string;
  closed: boolean;
  runner: ActionRunner;
}

export type ArtifactUpdateState = Pick<ArtifactState, 'title' | 'closed'>;

type Artifacts = MapStore<Record<string, ArtifactState>>;

export type WorkbenchViewType = 'code' | 'preview' | 'cloud';

export class WorkbenchStore {
  #filesStore = filesStore;
  #editorStore = new EditorStore(this.#filesStore);

  artifacts: Artifacts = import.meta.hot?.data.artifacts ?? map({});

  showWorkbench: WritableAtom<boolean> = import.meta.hot?.data.showWorkbench ?? atom(false);
  currentView: WritableAtom<WorkbenchViewType> = import.meta.hot?.data.currentView ?? atom('code');
  unsavedFiles: WritableAtom<Set<string>> = import.meta.hot?.data.unsavedFiles ?? atom(new Set<string>());
  mobileActiveTab: WritableAtom<'chat' | 'workbench'> = import.meta.hot?.data.mobileActiveTab ?? atom('chat');
  modifiedFiles = new Set<string>();
  artifactIdList: string[] = [];
  
  // Design mode state
  selectedElement: WritableAtom<any> = import.meta.hot?.data.selectedElement ?? atom(null);
  showDesignPanel: WritableAtom<boolean> = import.meta.hot?.data.showDesignPanel ?? atom(false);
  inspectMode: WritableAtom<boolean> = import.meta.hot?.data.inspectMode ?? atom(false);
  designMode: WritableAtom<boolean> = import.meta.hot?.data.designMode ?? atom(false);
  inspectorPrompt: WritableAtom<string | null> = import.meta.hot?.data.inspectorPrompt ?? atom(null);

  // Preview store - preview is handled by IframePreview component
  previews = atom<any[]>([]);

  // Terminal not needed - removed
  // showTerminal = atom(false);

  constructor() {
    if (import.meta.hot) {
      import.meta.hot.data.artifacts = this.artifacts;
      import.meta.hot.data.unsavedFiles = this.unsavedFiles;
      import.meta.hot.data.showWorkbench = this.showWorkbench;
      import.meta.hot.data.currentView = this.currentView;
      import.meta.hot.data.mobileActiveTab = this.mobileActiveTab;
      import.meta.hot.data.selectedElement = this.selectedElement;
      import.meta.hot.data.showDesignPanel = this.showDesignPanel;
      import.meta.hot.data.inspectMode = this.inspectMode;
      import.meta.hot.data.designMode = this.designMode;
      import.meta.hot.data.inspectorPrompt = this.inspectorPrompt;
    }

    // Subscribe to cloud project changes to update all action runners
    if (!import.meta.env.SSR) {
      cloudStore.subscribe((state) => {
        if (state.currentProject) {
          this.updateAllActionRunnersProjectId(state.currentProject);
        }
      });
    }
  }

  updateAllActionRunnersProjectId(projectId: string | null) {
    const artifacts = this.artifacts.get();
    Object.values(artifacts).forEach((artifact) => {
      artifact.runner.setProjectId(projectId);
    });
  }

  get files() {
    return this.#filesStore.files;
  }

  get currentDocument(): ReadableAtom<EditorDocument | undefined> {
    return this.#editorStore.currentDocument;
  }

  get selectedFile(): ReadableAtom<string | undefined> {
    return this.#editorStore.selectedFile;
  }

  get firstArtifact(): ArtifactState | undefined {
    return this.#getArtifact(this.artifactIdList[0]);
  }

  get filesCount(): number {
    return this.#filesStore.filesCount;
  }

  toggleTerminal(value?: boolean) {
    // No-op - terminal removed
  }

  attachTerminal(terminal: any) {
    // No-op - terminal removed
  }

  onTerminalResize(cols: number, rows: number) {
    // No-op - terminal removed
  }

  setDocuments(files: FileMap) {
    this.#editorStore.setDocuments(files);

    if (this.#filesStore.filesCount > 0 && this.currentDocument.get() === undefined) {
      for (const [filePath, dirent] of Object.entries(files)) {
        if (dirent?.type === 'file') {
          this.setSelectedFile(filePath);
          break;
        }
      }
    }
  }

  setShowWorkbench(show: boolean) {
    this.showWorkbench.set(show);
  }
  
  setSelectedElement(element: any) {
    this.selectedElement.set(element);
  }
  
  setShowDesignPanel(show: boolean) {
    this.showDesignPanel.set(show);
  }

  setInspectMode(mode: boolean) {
    this.inspectMode.set(mode);
  }

  setDesignMode(mode: boolean) {
    this.designMode.set(mode);
  }

  setInspectorPrompt(prompt: string | null) {
    this.inspectorPrompt.set(prompt);
  }

  setCurrentDocumentContent(newContent: string) {
    const filePath = this.currentDocument.get()?.filePath;

    if (!filePath) {
      return;
    }

    const originalContent = this.#filesStore.getFile(filePath)?.content;
    const unsavedChanges = originalContent !== undefined && originalContent !== newContent;

    this.#editorStore.updateFile(filePath, newContent);

    const currentDocument = this.currentDocument.get();

    if (currentDocument) {
      const previousUnsavedFiles = this.unsavedFiles.get();

      if (unsavedChanges && previousUnsavedFiles.has(currentDocument.filePath)) {
        return;
      }

      const newUnsavedFiles = new Set(previousUnsavedFiles);

      if (unsavedChanges) {
        newUnsavedFiles.add(currentDocument.filePath);
      } else {
        newUnsavedFiles.delete(currentDocument.filePath);
      }

      this.unsavedFiles.set(newUnsavedFiles);
    }
  }

  setCurrentDocumentScrollPosition(position: ScrollPosition) {
    const editorDocument = this.currentDocument.get();

    if (!editorDocument) {
      return;
    }

    const { filePath } = editorDocument;
    this.#editorStore.updateScrollPosition(filePath, position);
  }

  setSelectedFile(filePath: string | undefined) {
    this.#editorStore.setSelectedFile(filePath);
  }

  async saveFile(filePath: string) {
    const documents = this.#editorStore.documents.get();
    const document = documents[filePath];

    if (document === undefined) {
      return;
    }

    await this.#filesStore.saveFile(filePath, document.value);

    const newUnsavedFiles = new Set(this.unsavedFiles.get());
    newUnsavedFiles.delete(filePath);

    this.unsavedFiles.set(newUnsavedFiles);
  }

  async saveCurrentDocument() {
    const currentDocument = this.currentDocument.get();

    if (currentDocument === undefined) {
      return;
    }

    await this.saveFile(currentDocument.filePath);
  }

  resetCurrentDocument() {
    const currentDocument = this.currentDocument.get();

    if (currentDocument === undefined) {
      return;
    }

    const { filePath } = currentDocument;
    const file = this.#filesStore.getFile(filePath);

    if (!file) {
      return;
    }

    this.setCurrentDocumentContent(file.content);
  }

  async saveAllFiles() {
    for (const filePath of this.unsavedFiles.get()) {
      await this.saveFile(filePath);
    }
  }

  getFileModifcations() {
    return this.#filesStore.getFileModifications();
  }

  resetAllFileModifications() {
    this.#filesStore.resetFileModifications();
  }

  disableFileWatcher() {
    // No-op (no file watcher)
  }

  enableFileWatcher() {
    // No-op (no file watcher)
  }

  async flushWatcherBuffer() {
    // No-op (no file watcher)
  }

  abortAllActions() {
    // TODO: implement if needed
  }

  addArtifact({ messageId, title, id }: ArtifactCallbackData) {
    const artifact = this.#getArtifact(messageId);

    if (artifact) {
      return;
    }

    if (!this.artifactIdList.includes(messageId)) {
      this.artifactIdList.push(messageId);
    }

    const projectId = currentProjectId.get();

    this.artifacts.setKey(messageId, {
      id,
      title,
      closed: false,
      runner: new ActionRunner(projectId),
    });
  }

  updateArtifact({ messageId }: ArtifactCallbackData, state: Partial<ArtifactUpdateState>) {
    const artifact = this.#getArtifact(messageId);

    if (!artifact) {
      return;
    }

    this.artifacts.setKey(messageId, { ...artifact, ...state });
  }

  async addAction(data: ActionCallbackData) {
    const { messageId } = data;

    const artifact = this.#getArtifact(messageId);

    if (!artifact) {
      unreachable('Artifact not found');
    }

    artifact.runner.addAction(data);
  }

  async runAction(data: ActionCallbackData) {
    const { messageId } = data;

    const artifact = this.#getArtifact(messageId);

    if (!artifact) {
      unreachable('Artifact not found');
    }

    artifact.runner.runAction(data);
  }

  #getArtifact(id: string) {
    const artifacts = this.artifacts.get();
    return artifacts[id];
  }
}

export const workbenchStore = new WorkbenchStore();
