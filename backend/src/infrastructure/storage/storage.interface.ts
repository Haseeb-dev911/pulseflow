export type StorageProviderType = "LOCAL" | "CLOUDINARY";

export interface UploadStorageInput {
  workspaceId: string;
  buffer: Buffer;
  mimeType: string;
  extension: string;
}

export interface UploadStorageResult {
  storageKey: string;
  provider: StorageProviderType;
}

export interface IStorageProvider {
  readonly providerName: StorageProviderType;
  upload(input: UploadStorageInput): Promise<UploadStorageResult>;
  getStream(storageKey: string): Promise<NodeJS.ReadableStream>;
  delete(storageKey: string): Promise<void>;
}
