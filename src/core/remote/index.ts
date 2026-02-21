import { FileRemote } from './file';
import type { IRemote } from './types';
import type { RemoteConfig } from '../config';

export function resolveRemote(config: RemoteConfig): IRemote {
  switch (config.type) {
    case 'file':
      return new FileRemote(config);
    default:
      throw new Error(
        `Unsupported remote type: "${config.type}". Supported: file`
      );
  }
}

export type { IRemote, RemoteFile, RemoteManifest } from './types';
