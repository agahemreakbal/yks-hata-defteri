import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { G, Path, Circle, Rect, Line, Text as SvgText } from 'react-native-svg';
import { theme } from '@/src/lib/theme';
import { api } from '@/src/lib/api';

type Summary = {
  total_questions: number;
  solved: number;
  pending: number;
  root_cause: { reason: string; count: number; percentage: number }[];
  topic_alarms: { course: string; topic: string; count: number }[];
  predicted_score: number;
  course_breakdown: { course: string; total: number; solved: number }[];
};

const REASON_COLORS: Record<string, string> = {
  'Bilgi Eksikliği': '#F59E0B',
  'İşlem Hatası': '#EF4444',
  'Süre Yetmedi': '#8B5CF6',
  'Dikkatsizlik': '#10B981',
};

const W = Dimensions.get('window').width;

export default function AnalizScreen() {
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api.analyticsSummary()); } catch (e) { console.log(e); }
  }, []);

  useEffect(() => { (async () => { await load(); setLoading(false); })(); }, [load]);
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  if (loading || !data) return <SafeAreaView style={s.root}><View style={s.center}><ActivityIndicator size="large" color={theme.colors.brand} /></View></SafeAreaView>;

  const scoreProgress = Math.min(1, Math.max(0, (data.predicted_score - 200) / 300));

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.brand} />}>
        <View style={s.header}>
          <Text style={s.hLabel}>PERFORMANS</Text>
          <Text style={s.hTitle}>ANALİZ & GELİŞİM</Text>
        </View>

        {/* Predicted YKS Score */}
        <View style={s.scoreBox}>
          <Text style={s.scoreLbl}>TAHMİNİ YKS SKORU</Text>
          <Text testID="predicted-score" style={s.scoreNum}>{data.predicted_score}</Text>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${scoreProgress * 100}%` }]} />
          </View>
          <View style={s.scoreFooter}>
            <Text style={s.scoreFooterText}>200</Text>
            <Text style={s.scoreFooterText}>500</Text>
          </View>
          <View style={s.scoreStatsRow}>
            <View style={s.scoreStat}>
              <Text style={s.scoreStatNum}>{data.total_questions}</Text>
              <Text style={s.scoreStatLbl}>TOPLAM</Text>
            </View>
            <View style={s.vDivider} />
            <View style={s.scoreStat}>
              <Text style={[s.scoreStatNum, { color: theme.colors.success }]}>{data.solved}</Text>
              <Text style={s.scoreStatLbl}>ÇÖZÜLDÜ</Text>
            </View>
            <View style={s.vDivider} />
            <View style={s.scoreStat}>
              <Text style={[s.scoreStatNum, { color: theme.colors.danger }]}>{data.pending}</Text>
              <Text style={s.scoreStatLbl}>BEKLEYEN</Text>
            </View>
          </View>
        </View>

        {/* Root Cause */}
        <View style={s.section}>
          <View style={s.sectionHeader}><View style={s.dotAmber} /><Text style={s.sectionTitle}>KÖK NEDEN ANALİZİ</Text></View>
          {data.total_questions === 0 ? (
            <Text style={s.empty}>Henüz veri yok. Havuza soru ekle.</Text>
          ) : (
            <View style={s.card}>
              <PieChart data={data.root_cause} />
              <View style={{ marginTop: 16 }}>
                {data.root_cause.map(r => (
                  <View key={r.reason} testID={`rc-${r.reason}`} style={s.rcRow}>
                    <View style={[s.rcDot, { backgroundColor: REASON_COLORS[r.reason] }]} />
                    <Text style={s.rcLabel}>{r.reason}</Text>
                    <Text style={s.rcCount}>{r.count}</Text>
                    <Text style={s.rcPct}>%{r.percentage.toFixed(0)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* Topic Alarms */}
        <View style={s.section}>
          <View style={s.sectionHeader}><View style={s.dotRed} /><Text style={s.sectionTitle}>KONU ALARM SİSTEMİ</Text></View>
          <Text style={s.caption}>Son 14 günde 3+ hata yapılan konular</Text>
          {data.topic_alarms.length === 0 ? (
            <View style={s.emptyBox}><Text style={s.empty}>Alarm veren konu yok.</Text></View>
          ) : (
            data.topic_alarms.map((t, i) => (
              <View key={`${t.course}-${t.topic}`} testID={`alarm-${i}`} style={s.alarmRow}>
                <View style={s.alarmBadge}><Text style={s.alarmBadgeText}>{t.count}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.alarmCourse}>{t.course}</Text>
                  <Text style={s.alarmTopic}>{t.topic}</Text>
                </View>
                <Text style={s.alarmMeta}>HATA</Text>
              </View>
            ))
          )}
        </View>

        {/* Course Breakdown */}
        {data.course_breakdown.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}><View style={s.dotAmber} /><Text style={s.sectionTitle}>DERS DAĞILIMI</Text></View>
            <View style={s.card}>
              {data.course_breakdown.slice(0, 8).map(c => {
                const pct = c.total ? c.solved / c.total : 0;
                return (
                  <View key={c.course} testID={`cb-${c.course}`} style={s.cbRow}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={s.cbCourse} numberOfLines={1}>{c.course}</Text>
                      <Text style={s.cbCount}>{c.solved}/{c.total}</Text>
                    </View>
                    <View style={s.barTrack}>
                      <View style={[s.barFill, { width: `${pct * 100}%` }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function PieChart({ data }: { data: { reason: string; count: number; percentage: number }[] }) {
  const size = Math.min(W - 80, 220);
  const cx = size / 2, cy = size / 2, r = size / 2 - 10;
  const total = data.reduce((a, b) => a + b.count, 0);
  if (total === 0) return null;

  let cumulative = 0;
  const slices = data.filter(d => d.count > 0).map(d => {
    const start = cumulative / total * 2 * Math.PI;
    cumulative += d.count;
    const end = cumulative / total * 2 * Math.PI;
    const x1 = cx + r * Math.sin(start);
    const y1 = cy - r * Math.cos(start);
    const x2 = cx + r * Math.sin(end);
    const y2 = cy - r * Math.cos(end);
    const large = end - start > Math.PI ? 1 : 0;
    const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
    return { path, color: REASON_COLORS[d.reason] || theme.colors.brand };
  });

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={size} height={size}>
        <G>
          {slices.map((s, i) => <Path key={i} d={s.path} fill={s.color} stroke={theme.colors.surface} strokeWidth={2} />)}
          <Circle cx={cx} cy={cy} r={r * 0.5} fill={theme.colors.surfaceSecondary} />
          <SvgText x={cx} y={cy - 4} fill={theme.colors.onSurface} fontSize={22} fontWeight="900" textAnchor="middle">{total}</SvgText>
          <SvgText x={cx} y={cy + 16} fill={theme.colors.onSurfaceSecondary} fontSize={10} textAnchor="middle">HATA</SvgText>
        </G>
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  scroll: { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxxl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { marginBottom: theme.spacing.lg },
  hLabel: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  hTitle: { color: theme.colors.onSurface, fontSize: 22, fontWeight: '900', marginTop: 2 },
  scoreBox: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.brand, padding: theme.spacing.lg, borderRadius: theme.radius.md, marginBottom: theme.spacing.xl },
  scoreLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 2, fontWeight: '700', textAlign: 'center' },
  scoreNum: { color: theme.colors.brand, fontSize: 76, fontWeight: '900', textAlign: 'center', lineHeight: 84, marginTop: 4 },
  progressTrack: { height: 6, backgroundColor: theme.colors.surfaceTertiary, borderRadius: 3, marginTop: 4 },
  progressFill: { height: '100%', backgroundColor: theme.colors.brand, borderRadius: 3 },
  scoreFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  scoreFooterText: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700' },
  scoreStatsRow: { flexDirection: 'row', marginTop: 16, alignItems: 'center' },
  scoreStat: { flex: 1, alignItems: 'center' },
  scoreStatNum: { color: theme.colors.onSurface, fontSize: 24, fontWeight: '900' },
  scoreStatLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 9, letterSpacing: 1.5, fontWeight: '700', marginTop: 2 },
  vDivider: { width: 1, height: 32, backgroundColor: theme.colors.border },
  section: { marginBottom: theme.spacing.xl },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  dotRed: { width: 8, height: 8, backgroundColor: theme.colors.danger },
  dotAmber: { width: 8, height: 8, backgroundColor: theme.colors.brand },
  sectionTitle: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  caption: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginBottom: 12 },
  card: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 16, borderRadius: theme.radius.md },
  empty: { color: theme.colors.onSurfaceSecondary, fontSize: 13 },
  emptyBox: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 16, borderRadius: theme.radius.md },
  rcRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  rcDot: { width: 12, height: 12, borderRadius: 6 },
  rcLabel: { flex: 1, color: theme.colors.onSurface, fontSize: 13 },
  rcCount: { color: theme.colors.onSurfaceSecondary, fontSize: 12, fontWeight: '700', marginRight: 8 },
  rcPct: { color: theme.colors.brand, fontSize: 14, fontWeight: '900', minWidth: 44, textAlign: 'right' },
  alarmRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.danger, borderLeftWidth: 4, padding: 12, marginBottom: 8, gap: 12, borderRadius: theme.radius.md },
  alarmBadge: { width: 40, height: 40, backgroundColor: theme.colors.danger, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.sm },
  alarmBadgeText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  alarmCourse: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '800' },
  alarmTopic: { color: theme.colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  alarmMeta: { color: theme.colors.danger, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  cbRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  cbCourse: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '700', flex: 1, marginRight: 8 },
  cbCount: { color: theme.colors.brand, fontSize: 12, fontWeight: '900' },
  barTrack: { height: 6, backgroundColor: theme.colors.surfaceTertiary, borderRadius: 3 },
  barFill: { height: '100%', backgroundColor: theme.colors.brand, borderRadius: 3 },
});
