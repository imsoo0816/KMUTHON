/** Load the clearly labeled, bundled synthetic image only when it is selected for upload. */
export async function loadDemoGalleryFile(url: string, fetchImage: typeof fetch = fetch): Promise<File> {
  const response = await fetchImage(url);
  if (!response.ok) throw new Error('시연용 사진을 불러오지 못했어요.');
  return new File([await response.blob()], 'demo-photo.png', { type: 'image/png' });
}
