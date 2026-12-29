import { createElement } from 'react';
import type { RenderElementProps } from 'slate-react';
import { MentionElementComponent, ParagraphElement } from './Elements';

export { withMentions } from './withMentions';
export {
  serializeToDataEnums,
  serializeToText,
  deserializeFromText
} from './serialize';
export { EMPTY_VALUE } from './types';
export type {
  MentionElement,
  ParagraphElement,
  CustomElement,
  CustomText
} from './types';

export function renderElement(props: RenderElementProps) {
  if (props.element.type === 'mention') {
    return createElement(MentionElementComponent, { ...props, element: props.element });
  }
  return createElement(ParagraphElement, props);
}
