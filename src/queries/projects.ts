import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import type { ProjectDetail, ProjectInput, ProjectPartner, ProjectStatus } from '@/domain/types';

import { keys } from './keys';

export function useMyProjects() {
  return useQuery({ queryKey: keys.myProjects, queryFn: () => api.projects.mine() });
}

export function useProject(projectId: string) {
  return useQuery({
    queryKey: keys.project(projectId),
    queryFn: () => api.projects.get(projectId),
  });
}

/** Several projects with their teams, for finding who is on which. Skips any that did not load. */
export function useProjectDetails(projectIds: string[]): ProjectDetail[] {
  return useQueries({
    queries: projectIds.map((projectId) => ({
      queryKey: keys.project(projectId),
      queryFn: () => api.projects.get(projectId),
    })),
    combine: (results) => results.flatMap(({ data }) => (data ? [data] : [])),
  });
}

/** Refreshes everywhere a project shows up: lists, decks, and the names of its chats. */
function useRefreshProjects() {
  const client = useQueryClient();
  return (project?: ProjectDetail) => {
    if (project) client.setQueryData(keys.project(project.id), project);
    void client.invalidateQueries({ queryKey: keys.projects });
    void client.invalidateQueries({ queryKey: keys.decks });
    void client.invalidateQueries({ queryKey: keys.chats });
    void client.invalidateQueries({ queryKey: keys.invites });
  };
}

export function useCreateProject() {
  const refresh = useRefreshProjects();
  return useMutation({
    mutationFn: ({ input, partner }: { input: ProjectInput; partner?: ProjectPartner }) =>
      api.projects.create(input, partner),
    onSuccess: (project) => refresh(project),
  });
}

export function useUpdateProject(projectId: string) {
  const refresh = useRefreshProjects();
  return useMutation({
    mutationFn: (input: ProjectInput) => api.projects.update(projectId, input),
    onSuccess: (project) => refresh(project),
  });
}

export function useSetProjectStatus(projectId: string) {
  const refresh = useRefreshProjects();
  return useMutation({
    mutationFn: (status: ProjectStatus) => api.projects.setStatus(projectId, status),
    onSuccess: () => refresh(),
  });
}
