export interface CreateSpaceRequest {
  id: string;
  ownerSubjectType?: string;
  ownerSubjectId?: string;
  displayName: string;
  spaceType: 'personal' | 'team' | 'knowledge_base' | 'ai_generated' | 'git_repository' | 'deployment' | 'app_upload' | 'im' | 'rtc' | 'notary' | 'website' | 'documents' | 'certificate';
  presentationIcon?: string;
  presentationColor?: string;
  description?: string;
}
