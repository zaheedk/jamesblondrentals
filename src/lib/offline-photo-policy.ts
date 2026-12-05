export function ownsOfflinePhoto(ownerId: string | undefined, userId: string | undefined) {
  return Boolean(ownerId && userId && ownerId === userId);
}