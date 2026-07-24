import { useCallback, useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/lib/theme';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/lib/auth-context';

type Task = { id: string; course: string; topic: string; question_count: number; status: string; is_critical: boolean; priority?: string };
type CriticalQ = { id: string; image_base64: string; course: string; topic: string; reason: string };

const PRIORITY_COLORS: Record<string, string> = {
  'Yüksek Öncelik': '#EF4444',
  'Orta Öncelik': '#F59E0B',
  'Düşük Öncelik': '#71717A',
};

export default function PanelScreen() {
  const { user, refresh, logout } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [critical, setCritical] = useState<CriticalQ[]>([]);
  const [missions, setMissions] = useState<Task[]>([]);
  const [missionsMsg, setMissionsMsg] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<any[]>([]);
  const [quizTotal, setQuizTotal] = useState(0);
  const [branchSummary, setBranchSummary] = useState<{ total: number; average_net: number; improvement_pct: number; best_subject: { subject: string; average_net: number } | null; weakest_subject: { subject: string; average_net: number } | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, c, m, wq, bs] = await Promise.all([
        api.getTodayTasks(),
        api.criticalQuestions(),
        api.dailyMissions(),
        api.weeklyQuiz(),
        api.branchTrialStats(),
      ]);
      setTasks(t);
      setCritical(c);
      setMissions(m.missions || []);
      setMissionsMsg(m.message);
      setQuiz(wq.quiz || []);
      setQuizTotal(wq.total_pending || 0);
      setBranchSummary({
        total: bs.total, average_net: bs.average_net, improvement_pct: bs.improvement_pct,
        best_subject: bs.best_subject, weakest_subject: bs.weakest_subject,
      });
      await refresh();
    } catch (e) {
      console.log('load error', e);
    }
  }, [refresh]);

  useEffect(() => { (async () => { await load(); setLoading(false); })(); }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const doAction = async (id: string, action: 'complete' | 'postpone') => {
    setBusyId(id);
    try {
      const r = await api.taskAction(id, action);
      setTasks(r.tasks);
      await refresh();
    } catch (e) { console.log('action err', e); }
    finally { setBusyId(null); }
  };

  if (loading) {
    return (
      <SafeAreaView style={s.root}>
        <View style={s.center}><ActivityIndicator size="large" color={theme.colors.brand} /></View>
      </SafeAreaView>
    );
  }

  const completedCount = tasks.filter(t => t.status === 'completed').length;

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.brand} />}
      >
        {/* Header */}
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.hello}>MERHABA</Text>
            <Text testID="panel-user-email" style={s.email} numberOfLines={1}>{user?.email}</Text>
          </View>
          <Pressable testID="logout-button" onPress={logout} style={s.iconBtn}>
            <Ionicons name="log-out-outline" size={22} color={theme.colors.onSurfaceSecondary} />
          </Pressable>
        </View>

        {/* YKS 2027 Countdown */}
        <CountdownCard />

        {/* AI Daily Missions (🎯 Bugünkü Görev) */}
        <View style={s.section}>
          <View style={s.sectionHeaderRow}>
            <Text style={{ fontSize: 16 }}>🎯</Text>
            <Text style={s.sectionTitle}>BUGÜNKÜ GÖREV</Text>
            <View style={{ flex: 1 }} />
            <View style={s.aiTag}><Text style={s.aiTagText}>AI ÖNERİSİ</Text></View>
          </View>
          {missions.length === 0 ? (
            <View style={s.emptyBox}>
              <Text style={s.emptyText}>{missionsMsg || 'Görev oluşturmak için yeni sorular yükleyin.'}</Text>
            </View>
          ) : (
            missions.map(t => (
              <View key={`m-${t.id}`} testID={`mission-${t.course}-${t.topic}`} style={[s.taskRow, t.is_critical && s.taskRowCritical, !t.is_critical && t.priority === 'Yüksek Öncelik' && s.taskRowHighPri]}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={s.taskCourse}>{t.course}</Text>
                    {t.is_critical && <View style={s.tag}><Text style={s.tagText}>KRİTİK</Text></View>}
                    {t.priority && t.priority !== 'Orta Öncelik' && (
                      <View style={[s.priTag, { backgroundColor: PRIORITY_COLORS[t.priority] }]}>
                        <Text style={s.priTagText}>{t.priority === 'Yüksek Öncelik' ? 'YÜKSEK' : 'DÜŞÜK'}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.taskTopic}>{t.topic} — {t.question_count} soru</Text>
                </View>
                <View style={s.taskBtns}>
                  <Pressable
                    testID={`mission-complete-${t.course}-${t.topic}`}
                    onPress={() => doAction(t.id, 'complete')}
                    disabled={busyId === t.id}
                    style={[s.btnComplete, busyId === t.id && { opacity: 0.5 }]}
                  >
                    <Ionicons name="checkmark" size={16} color={theme.colors.onBrand} />
                    <Text style={s.btnCompleteText}>TAMAM</Text>
                  </Pressable>
                  <Pressable
                    testID={`mission-postpone-${t.course}-${t.topic}`}
                    onPress={() => doAction(t.id, 'postpone')}
                    disabled={busyId === t.id}
                    style={[s.btnPostpone, busyId === t.id && { opacity: 0.5 }]}
                  >
                    <Ionicons name="time-outline" size={16} color={theme.colors.onSurface} />
                    <Text style={s.btnPostponeText}>ERTELE</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Streak Counter */}
        <View style={s.streakBox}>
          <View style={s.streakLeft}>
            <Text style={s.streakLabel}>ÜST ÜSTE GÜN</Text>
            <Text testID="streak-counter" style={s.streakNum}>{user?.streak ?? 0}</Text>
            <Text style={s.streakSub}>Streak</Text>
          </View>
          <View style={s.streakRight}>
            <View style={s.statBlock}>
              <Text style={s.statNum}>{completedCount}</Text>
              <Text style={s.statLabel}>BUGÜN TAMAM</Text>
            </View>
            <View style={s.divider} />
            <View style={s.statBlock}>
              <Text style={s.statNum}>{tasks.length}</Text>
              <Text style={s.statLabel}>TOPLAM GÖREV</Text>
            </View>
          </View>
        </View>

        {/* Branş Denemesi Özeti */}
        {branchSummary && branchSummary.total > 0 && (
          <View testID="branch-summary-card" style={s.branchCard}>
            <View style={s.branchCardHead}>
              <Text style={{ fontSize: 14 }}>📘</Text>
              <Text style={s.branchCardTitle}>BRANŞ DENEMESİ ÖZETİ</Text>
            </View>
            <View style={s.branchCardStats}>
              <View style={s.branchCardStat}>
                <Text testID="branch-summary-total" style={s.branchCardNum}>{branchSummary.total}</Text>
                <Text style={s.branchCardLbl}>TOPLAM</Text>
              </View>
              <View style={s.branchCardDivider} />
              <View style={s.branchCardStat}>
                <Text testID="branch-summary-avg" style={[s.branchCardNum, { color: '#8B5CF6' }]}>{branchSummary.average_net.toFixed(2)}</Text>
                <Text style={s.branchCardLbl}>ORT. NET</Text>
              </View>
              <View style={s.branchCardDivider} />
              <View style={s.branchCardStat}>
                <Text testID="branch-summary-improvement" style={[s.branchCardNum, { color: branchSummary.improvement_pct >= 0 ? theme.colors.success : theme.colors.danger }]}>
                  {branchSummary.improvement_pct >= 0 ? '+' : ''}{branchSummary.improvement_pct.toFixed(0)}%
                </Text>
                <Text style={s.branchCardLbl}>GELİŞİM</Text>
              </View>
            </View>
            {(branchSummary.best_subject || branchSummary.weakest_subject) && (
              <View style={{ marginTop: 10, gap: 6 }}>
                {branchSummary.best_subject && (
                  <View style={s.branchCardMiniRow}>
                    <Text style={s.branchCardMiniLbl}>🏆 EN BAŞARILI:</Text>
                    <Text style={s.branchCardMiniVal} numberOfLines={1}>
                      {branchSummary.best_subject.subject} · {branchSummary.best_subject.average_net.toFixed(2)}
                    </Text>
                  </View>
                )}
                {branchSummary.weakest_subject && branchSummary.weakest_subject.subject !== branchSummary.best_subject?.subject && (
                  <View style={s.branchCardMiniRow}>
                    <Text style={[s.branchCardMiniLbl, { color: theme.colors.danger }]}>⚠️ EN ZAYIF:</Text>
                    <Text style={s.branchCardMiniVal} numberOfLines={1}>
                      {branchSummary.weakest_subject.subject} · {branchSummary.weakest_subject.average_net.toFixed(2)}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* Critical Repeat */}
        <View style={s.section}>
          <View style={s.sectionHeaderRow}>
            <View style={s.dotRed} />
            <Text style={s.sectionTitle}>KRİTİK TEKRAR / ALARM</Text>
          </View>
          {critical.length === 0 ? (
            <View style={s.emptyBox}><Text style={s.emptyText}>Süresi geçmiş soru yok. Temiz durum.</Text></View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {critical.map(q => (
                <View key={q.id} testID={`critical-item-${q.id}`} style={s.criticalCard}>
                  <View style={s.criticalBadge}><Text style={s.criticalBadgeText}>SÜRESİ GEÇTİ</Text></View>
                  {q.image_base64 ? (
                    <Image source={{ uri: `data:image/jpeg;base64,${q.image_base64}` }} style={s.criticalImg} />
                  ) : <View style={[s.criticalImg, { backgroundColor: theme.colors.surfaceTertiary }]} />}
                  <Text style={s.critCourse} numberOfLines={1}>{q.course}</Text>
                  <Text style={s.critTopic} numberOfLines={1}>{q.topic}</Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Today's Tasks */}
        <View style={s.section}>
          <View style={s.sectionHeaderRow}>
            <View style={s.dotAmber} />
            <Text style={s.sectionTitle}>BUGÜNÜN GÖREVLERİ</Text>
          </View>
          {tasks.length === 0 ? (
            <View style={s.emptyBox}>
              <Text style={s.emptyText}>Bekleyen görev yok. Havuza soru ekleyerek başla.</Text>
            </View>
          ) : (
            tasks.map(t => (
              <View key={t.id} testID={`task-item-${t.course}-${t.topic}`} style={[s.taskRow, t.is_critical && s.taskRowCritical, !t.is_critical && t.priority === 'Yüksek Öncelik' && s.taskRowHighPri]}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={s.taskCourse}>{t.course}</Text>
                    {t.is_critical && <View style={s.tag}><Text style={s.tagText}>KRİTİK</Text></View>}
                    {t.priority && t.priority !== 'Orta Öncelik' && (
                      <View style={[s.priTag, { backgroundColor: PRIORITY_COLORS[t.priority] }]}>
                        <Text style={s.priTagText}>{t.priority === 'Yüksek Öncelik' ? 'YÜKSEK' : 'DÜŞÜK'}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.taskTopic}>{t.topic} — {t.question_count} soru</Text>
                  {t.status !== 'pending' && (
                    <Text style={[s.taskStatus, t.status === 'completed' ? { color: theme.colors.success } : { color: theme.colors.onSurfaceSecondary }]}>
                      {t.status === 'completed' ? '✓ Tamamlandı' : '⏸ Ertelendi'}
                    </Text>
                  )}
                </View>
                {t.status === 'pending' && (
                  <View style={s.taskBtns}>
                    <Pressable
                      testID={`task-complete-${t.course}-${t.topic}`}
                      onPress={() => doAction(t.id, 'complete')}
                      disabled={busyId === t.id}
                      style={[s.btnComplete, busyId === t.id && { opacity: 0.5 }]}
                    >
                      <Ionicons name="checkmark" size={16} color={theme.colors.onBrand} />
                      <Text style={s.btnCompleteText}>TAMAM</Text>
                    </Pressable>
                    <Pressable
                      testID={`task-postpone-${t.course}-${t.topic}`}
                      onPress={() => doAction(t.id, 'postpone')}
                      disabled={busyId === t.id}
                      style={[s.btnPostpone, busyId === t.id && { opacity: 0.5 }]}
                    >
                      <Ionicons name="time-outline" size={16} color={theme.colors.onSurface} />
                      <Text style={s.btnPostponeText}>ERTELE</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        {/* Weekly Mini Quiz */}
        <View style={s.section}>
          <View style={s.sectionHeaderRow}>
            <Text style={{ fontSize: 16 }}>🧠</Text>
            <Text style={s.sectionTitle}>HAFTALIK MİNİ TARAMA</Text>
            <View style={{ flex: 1 }} />
            {quiz.length > 0 && (
              <Text style={s.smallMeta}>{quiz.length}/{quizTotal}</Text>
            )}
          </View>
          {quiz.length === 0 ? (
            <View style={s.emptyBox}>
              <Text style={s.emptyText}>Tekrar edilecek bekleyen soru yok. Havuza yeni sorular ekleyin.</Text>
            </View>
          ) : (
            <>
              <Text style={s.caption}>Bekleyen ve süresi geçmiş sorulardan hızlı tarama.</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8 }}>
                {quiz.map(q => (
                  <View key={`q-${q.id}`} testID={`quiz-item-${q.id}`} style={[s.quizCard, q.is_expired && { borderColor: theme.colors.danger }]}>
                    {q.image_base64 ? (
                      <Image source={{ uri: `data:image/jpeg;base64,${q.image_base64}` }} style={s.quizImg} />
                    ) : <View style={[s.quizImg, { backgroundColor: theme.colors.surfaceTertiary }]} />}
                    {q.is_expired && <View style={s.quizBadge}><Text style={s.quizBadgeText}>SÜRESİ GEÇTİ</Text></View>}
                    <Text style={s.quizCourse} numberOfLines={1}>{q.course}</Text>
                    <Text style={s.quizTopic} numberOfLines={1}>{q.topic}</Text>
                  </View>
                ))}
              </ScrollView>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// YKS 2027 target date: June 19, 2027 (typical YKS Saturday session)
const YKS_TARGET = new Date('2027-06-19T00:00:00');

function CountdownCard() {
  const days = useMemo(() => {
    const now = new Date();
    const diffMs = YKS_TARGET.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }, []);
  return (
    <View testID="yks-countdown-card" style={s.countdown}>
      <View style={s.countdownLeft}>
        <Text style={s.countdownLbl}>YKS 2027&apos;YE KALAN SÜRE</Text>
        <Text style={s.countdownSub}>19 Haziran 2027 · Cumartesi</Text>
      </View>
      <View style={s.countdownRight}>
        <Text testID="yks-countdown-days" style={s.countdownNum}>{days}</Text>
        <Text style={s.countdownUnit}>GÜN</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  scroll: { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxxl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.lg },
  hello: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  email: { color: theme.colors.onSurface, fontSize: 16, fontWeight: '700', marginTop: 2 },
  iconBtn: { padding: theme.spacing.sm },
  countdown: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.brand, borderLeftWidth: 4, padding: theme.spacing.lg, borderRadius: theme.radius.md, marginBottom: theme.spacing.lg },
  countdownLeft: { flex: 1 },
  countdownLbl: { color: theme.colors.brand, fontSize: 11, letterSpacing: 1.5, fontWeight: '800' },
  countdownSub: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginTop: 4 },
  countdownRight: { alignItems: 'flex-end' },
  countdownNum: { color: theme.colors.onSurface, fontSize: 40, fontWeight: '900', lineHeight: 44 },
  countdownUnit: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1.5, fontWeight: '700', marginTop: -2 },
  streakBox: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg, borderRadius: theme.radius.md, flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.xl },
  streakLeft: { flex: 1, borderRightWidth: 1, borderRightColor: theme.colors.border, paddingRight: theme.spacing.md },
  streakLabel: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1.5, fontWeight: '700' },
  streakNum: { color: theme.colors.brand, fontSize: 68, fontWeight: '900', lineHeight: 72, marginTop: -4 },
  streakSub: { color: theme.colors.onSurfaceSecondary, fontSize: 11, letterSpacing: 1 },
  streakRight: { flex: 1, paddingLeft: theme.spacing.md },
  statBlock: { paddingVertical: theme.spacing.xs },
  statNum: { color: theme.colors.onSurface, fontSize: 28, fontWeight: '900' },
  statLabel: { color: theme.colors.onSurfaceSecondary, fontSize: 9, letterSpacing: 1.5, fontWeight: '700', marginTop: 2 },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: theme.spacing.sm },
  section: { marginBottom: theme.spacing.xl },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: theme.spacing.md },
  dotRed: { width: 8, height: 8, backgroundColor: theme.colors.danger },
  dotAmber: { width: 8, height: 8, backgroundColor: theme.colors.brand },
  sectionTitle: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  emptyBox: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg, borderRadius: theme.radius.md },
  emptyText: { color: theme.colors.onSurfaceSecondary, fontSize: 13 },
  criticalCard: { width: 140, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.danger, padding: theme.spacing.sm, borderRadius: theme.radius.md },
  criticalBadge: { backgroundColor: theme.colors.danger, alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, marginBottom: theme.spacing.xs },
  criticalBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  criticalImg: { width: '100%', height: 80, borderRadius: theme.radius.sm, marginBottom: theme.spacing.xs },
  critCourse: { color: theme.colors.brand, fontSize: 11, fontWeight: '800' },
  critTopic: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginTop: 2 },
  taskRow: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.md, borderRadius: theme.radius.md, marginBottom: theme.spacing.sm },
  taskRowCritical: { borderColor: theme.colors.danger, borderLeftWidth: 4 },
  taskRowHighPri: { borderColor: theme.colors.danger, borderLeftWidth: 4, borderLeftColor: '#EF4444' },
  priTag: { paddingHorizontal: 6, paddingVertical: 2 },
  priTagText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  taskCourse: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '800' },
  taskTopic: { color: theme.colors.onSurfaceSecondary, fontSize: 13, marginTop: 2 },
  taskStatus: { fontSize: 12, marginTop: 6, fontWeight: '700' },
  tag: { backgroundColor: theme.colors.danger, paddingHorizontal: 6, paddingVertical: 2 },
  tagText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  taskBtns: { flexDirection: 'row', marginTop: theme.spacing.md, gap: 8 },
  btnComplete: { flex: 1, backgroundColor: theme.colors.brand, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 4, borderRadius: theme.radius.sm },
  btnCompleteText: { color: theme.colors.onBrand, fontWeight: '900', fontSize: 12, letterSpacing: 1 },
  btnPostpone: { flex: 1, backgroundColor: theme.colors.surfaceTertiary, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 4, borderRadius: theme.radius.sm, borderWidth: 1, borderColor: theme.colors.border },
  btnPostponeText: { color: theme.colors.onSurface, fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  aiTag: { backgroundColor: '#8B5CF6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  aiTagText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  smallMeta: { color: theme.colors.brand, fontSize: 11, fontWeight: '900' },
  caption: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginBottom: 10 },
  quizCard: { width: 130, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.sm, borderRadius: theme.radius.md },
  quizImg: { width: '100%', height: 80, borderRadius: theme.radius.sm, marginBottom: 6 },
  quizBadge: { position: 'absolute', top: 10, left: 10, backgroundColor: theme.colors.danger, paddingHorizontal: 5, paddingVertical: 2 },
  quizBadgeText: { color: '#fff', fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  quizCourse: { color: theme.colors.brand, fontSize: 11, fontWeight: '800' },
  quizTopic: { color: theme.colors.onSurfaceSecondary, fontSize: 10, marginTop: 2 },
  branchCard: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: '#8B5CF6', borderLeftWidth: 4, padding: theme.spacing.lg, borderRadius: theme.radius.md, marginBottom: theme.spacing.xl },
  branchCardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  branchCardTitle: { color: theme.colors.onSurface, fontSize: 12, fontWeight: '900', letterSpacing: 1.5 },
  branchCardStats: { flexDirection: 'row', alignItems: 'center' },
  branchCardStat: { flex: 1, alignItems: 'center' },
  branchCardNum: { color: theme.colors.onSurface, fontSize: 22, fontWeight: '900' },
  branchCardLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 9, letterSpacing: 1.2, fontWeight: '700', marginTop: 2 },
  branchCardDivider: { width: 1, height: 28, backgroundColor: theme.colors.border },
  branchCardMiniRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  branchCardMiniLbl: { color: theme.colors.success, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  branchCardMiniVal: { flex: 1, color: theme.colors.onSurface, fontSize: 11, fontWeight: '700' },
});
