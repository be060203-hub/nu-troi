import type { Resource, ResourceTrack, TopicResource } from "@/types";

export interface DriveFolderEntry {
  id: string;
  title: string;
  description: string;
  driveUrl: string;
  subjectId: string | null;
  track?: ResourceTrack;
}

// Dữ liệu thư mục và tài liệu Google Drive nhạy cảm đã được gỡ khỏi mã nguồn công khai.
// Toàn bộ tài liệu nội bộ được lưu và đồng bộ trực tiếp trong Supabase sau khi đăng nhập.
export const DRIVE_FOLDERS: DriveFolderEntry[] = [];

export function createDriveBookResources(_today: string): Resource[] {
  return [];
}

export function createDriveTopicResourceLinks(): TopicResource[] {
  return [];
}
