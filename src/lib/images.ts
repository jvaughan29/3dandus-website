// Single place that decides where images are served from (the Worker serves /media/* from R2).
const MEDIA_BASE = "/media";

export const mediaUrl = (key: string) => `${MEDIA_BASE}/${key}`;

export interface ProductImage {
  url: string;
  thumbUrl: string;
}
