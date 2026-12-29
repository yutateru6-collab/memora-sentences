export type ExternalAiProvider = 'gemini' | 'chatgpt' | 'claude';

interface ExternalAiOption {
  id: ExternalAiProvider;
  label: string;
  url: string;
  mark: string;
}

export const EXTERNAL_AI_OPTIONS: ExternalAiOption[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    url: 'https://gemini.google.com/app',
    mark: 'G',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    url: 'https://chatgpt.com/',
    mark: 'GPT',
  },
  {
    id: 'claude',
    label: 'Claude',
    url: 'https://claude.ai/new',
    mark: 'C',
  },
];

// Only copy to the user's clipboard. No prompt or material goes in a link.
export const copyInstructions = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.readOnly = true;
    const previous = document.activeElement;
    document.body.appendChild(textarea);
    try {
      textarea.focus({ preventScroll: true });
      textarea.select();
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      textarea.remove();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    }
  }
};
