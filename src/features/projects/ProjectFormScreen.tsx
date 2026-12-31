import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/FormPickers';
import { ColorField, IconField } from '@/components/Pickers';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { PROJECT_ICONS, type IconName } from '@/constants/options';
import { createProject, deleteProject, getProject, updateProject } from '@/repositories/projectsRepository';
import { DATA_COLOR_DEFAULT } from '@/theme/tokens';
import type { ProjectStatus } from '@/types/models';
import { dateKeyStartMs } from '@/utils/date';
import { errorMessage } from '@/utils/id';

export function ProjectFormScreen() {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const projectId = params.id ? Number(params.id) : null;
  const isEditing = projectId !== null && Number.isFinite(projectId);

  const { data, loading, error, refresh } = useQuery(async () => {
    if (!isEditing || projectId === null) return { project: null };
    return { project: await getProject(projectId) };
  }, [projectId, isEditing]);

  const [initialized, setInitialized] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string>(DATA_COLOR_DEFAULT);
  const [icon, setIcon] = useState<string>('folder-outline');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<string | null>(null);
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.project) {
      const project = data.project;
      setName(project.name);
      setDescription(project.description);
      setColor(project.color);
      setIcon(project.icon);
      setStartDate(project.startDate);
      setDeadline(project.deadline);
      setStatus(project.status);
    }
    setInitialized(true);
  }, [data, initialized]);

  const handleSave = async () => {
    setFormError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Give your project a name.');
      return;
    }
    if (startDate && deadline && deadline < startDate) {
      setFormError('The deadline cannot be before the start date.');
      return;
    }
    setSaving(true);
    try {
      const input = {
        name: cleanName,
        description: description.trim(),
        color,
        icon,
        startDate,
        deadline,
        status,
      };
      if (isEditing && projectId !== null) {
        await updateProject(projectId, input);
        toast('Project updated.', 'success');
      } else {
        await createProject(input);
        toast('Project created.', 'success');
      }
      if (router.canGoBack()) router.back();
      else router.replace('/projects' as Href);
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this project.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing || projectId === null) return;
    const ok = await confirm({
      title: 'Delete project?',
      message: 'The project will be removed. Its tasks stay in your task list without a project.',
      confirmLabel: 'Delete project',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteProject(projectId);
      toast('Project deleted.', 'success');
      router.replace('/projects' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this project.'), 'error');
    }
  };

  return (
    <StackScreen title={isEditing ? 'Edit project' : 'New project'} subtitle="Give your outcome a home" refreshing={false} onRefresh={refresh}>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {loading && !data ? (
        <Card>
          <LoadingState />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ gap: 14 }}>
              <TextField label="Project name" value={name} onChangeText={setName} placeholder="e.g. Portfolio redesign" required maxLength={100} />
              <TextField
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="What does done look like?"
                multiline
                maxLength={600}
              />
            </View>
          </Card>

          <Card>
            <View style={{ gap: 16 }}>
              <ColorField label="Colour" value={color} onChange={setColor} />
              <IconField
                label="Icon"
                value={icon}
                onChange={(next: IconName) => setIcon(next)}
                icons={PROJECT_ICONS}
                color={color}
              />
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Timeline & status</AppText>
              <DateField label="Start date" value={startDate} onChange={setStartDate} allowClear placeholder="No start date" />
              <DateField
                label="Deadline"
                value={deadline}
                onChange={setDeadline}
                allowClear
                placeholder="No deadline"
                minimumDate={startDate ? new Date(dateKeyStartMs(startDate)) : undefined}
              />
              {isEditing ? (
                <View style={{ gap: 8 }}>
                  <AppText variant="label" color="secondary">
                    Status
                  </AppText>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Chip label="Active" icon="play-outline" selected={status === 'active'} onPress={() => setStatus('active')} />
                    <Chip label="Completed" icon="checkmark-done-outline" selected={status === 'completed'} onPress={() => setStatus('completed')} />
                  </View>
                </View>
              ) : null}
            </View>
          </Card>

          {formError ? <ErrorBanner message={formError} /> : null}
          <Button
            label={isEditing ? 'Save changes' : 'Create project'}
            icon="checkmark-outline"
            size="lg"
            onPress={() => void handleSave()}
            loading={saving}
            fullWidth
          />
          {isEditing ? (
            <Button label="Delete project" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
          ) : null}
        </>
      )}
    </StackScreen>
  );
}
