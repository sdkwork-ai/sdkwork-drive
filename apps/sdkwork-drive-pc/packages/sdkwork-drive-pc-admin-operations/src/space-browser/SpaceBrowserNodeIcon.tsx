import {
  Archive,
  File as FileIcon,
  FileText,
  Folder,
  Image as ImageIcon,
  Link2,
  Music,
  Video,
} from 'lucide-react';
import type { SpaceBrowserNode } from './types';
import { resolveSpaceBrowserCategory } from './spaceBrowserFormat';

/**
 * Kind glyph for one node.
 *
 * Color is decorative only: the node type is always printed next to the name,
 * so the icon never becomes the only signal of what a row is.
 */
export function SpaceBrowserNodeIcon({
  node,
  size = 18,
}: {
  node: SpaceBrowserNode;
  size?: number;
}) {
  if (node.nodeType === 'folder') {
    return <Folder aria-hidden="true" className="sdwb-icon sdwb-icon--folder" size={size} />;
  }
  if (node.nodeType === 'shortcut' || node.nodeType === 'virtual_reference') {
    return <Link2 aria-hidden="true" className="sdwb-icon sdwb-icon--link" size={size} />;
  }
  switch (resolveSpaceBrowserCategory(node)) {
    case 'image':
      return <ImageIcon aria-hidden="true" className="sdwb-icon sdwb-icon--image" size={size} />;
    case 'video':
      return <Video aria-hidden="true" className="sdwb-icon sdwb-icon--video" size={size} />;
    case 'audio':
      return <Music aria-hidden="true" className="sdwb-icon sdwb-icon--audio" size={size} />;
    case 'text':
    case 'document':
      return <FileText aria-hidden="true" className="sdwb-icon sdwb-icon--document" size={size} />;
    case 'archive':
      return <Archive aria-hidden="true" className="sdwb-icon sdwb-icon--archive" size={size} />;
    default:
      return <FileIcon aria-hidden="true" className="sdwb-icon sdwb-icon--binary" size={size} />;
  }
}
