import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { ProgressBar } from '@/components/Progress';
import { StackScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { asIconName } from '@/constants/options';
import { listProjects } from '@/repositories/projectsRepository';
import type { ProjectSummary } from '@/types/models';
import { formatDateKey } from '@/utils/date';

type Filter = 'all' | 'active' | 'completed';

export function ProjectsScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const { data: projects, loading, refreshing, error, refresh } = useQuery(() => listProjects(), []);

  const filtered = useMemo(() => {
    const list = projects ?? [];
    return list.filter((project) => filter === 'all' || project.status === filter);
  }, [projects, filter]);

  const activeCount = (projects ?? []).filter((project) => project.status === 'active').length;
  const completedCount = (projects ?? []).length - activeCount;

  return (
    <StackScreen
      title="Projects"
      subtitle="Bigger outcomes, broken into steps"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <IconButton
          icon="add"
          accessibilityLabel="New project"
          backgroundColor={colors.primary}
          color={colors.onPrimary}
          onPress={() => router.push('/projects/form' as Href)}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <SegmentedControl
        options={[
          { value: 'all', label: `All (${(projects ?? []).length})` },
          { value: 'active', label: `Active (${activeCount})` },
          { value: 'completed', label: `Done (${completedCount})` },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {loading && !projects ? (
        <Card>
          <LoadingState label="Loading projects…" />
        </Card>
      ) : (projects?.length ?? 0) === 0 ? (
        <Card>
          <EmptyState
            icon="folder-open-outline"
            title="No projects yet"
            message="Group related tasks under a project, give it a colour and icon, and watch progress add up."
            actionLabel="Create a project"
            onAction={() => router.push('/projects/form' as Href)}
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            compact
            icon="funnel-outline"
            title={filter === 'active' ? 'No active projects' : 'No completed projects yet'}
            message={filter === 'active' ? 'Everything is wrapped up. Start something new?' : 'Completed projects will be archived here.'}
            actionLabel={filter === 'active' ? 'New project' : undefined}
            onAction={filter === 'active' ? () => router.push('/projects/form' as Href) : undefined}
          />
        </Card>
      ) : (
        <FadeInView key={filter} style={{ gap: 12 }}>
          {filter === 'all' ? <SectionTitle title="Your projects" subtitle={`${filtered.length} shown`} /> : null}
          {filtered.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onPress={() => router.push(`/projects/${project.id}` as Href)}
            />
          ))}
        </FadeInView>
      )}
    </StackScreen>
  );
}

export function ProjectCard({ project, onPress }: { project: ProjectSummary; onPress: () => void }) {
  const { theme } = useTheme();
  const { colors } = theme;
  const ratio = project.totalTasks > 0 ? project.completedTasks / project.totalTasks : 0;
  const done = project.status === 'completed';
  return (
    <Card onPress={onPress} accessibilityLabel={`Open project ${project.name}`}>
      <View style={styles.rowTop}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: theme.radii.md,
            backgroundColor: project.color,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name={asIconName(project.icon, 'folder-outline')} size={22} color={readableOn(project.color)} />
        </View>
        <View style={styles.flex}>
          <AppText variant="subheading" numberOfLines={1}>
            {project.name}
          </AppText>
          {project.description ? (
            <AppText variant="caption" color="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
              {project.description}
            </AppText>
          ) : null}
        </View>
        <Chip
          label={done ? 'Completed' : 'Active'}
          size="sm"
          color={done ? colors.success : colors.primary}
          selected
        />
      </View>

      <View style={{ marginTop: 14 }}>
        <View style={styles.progressLabel}>
          <AppText variant="caption" color="secondary">
            {project.totalTasks === 0
              ? 'No tasks yet'
              : `${project.completedTasks} of ${project.totalTasks} tasks complete`}
          </AppText>
          {project.totalTasks > 0 ? (
            <AppText variant="caption" weight="700" color="primary">
              {Math.round(ratio * 100)}%
            </AppText>
          ) : null}
        </View>
        <ProgressBar progress={ratio} color={project.color} style={{ marginTop: 6 }} />
      </View>

      {project.startDate || project.deadline ? (
        <View style={[styles.metaRow, { marginTop: 12 }]}>
          {project.startDate ? (
            <View style={styles.metaItem}>
              <Ionicons name="play-outline" size={13} color={colors.muted} />
              <AppText variant="caption" color="secondary">
                {formatDateKey(project.startDate, 'short')}
              </AppText>
            </View>
          ) : null}
          {project.deadline ? (
            <View style={styles.metaItem}>
              <Ionicons name="flag-outline" size={13} color={colors.muted} />
              <AppText variant="caption" color="secondary">
                Due {formatDateKey(project.deadline, 'short')}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  progressLabel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
