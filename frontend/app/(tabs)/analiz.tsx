import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Dimensions, Pressable, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { G, Path, Circle, Line, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/lib/theme';
import { api } from '@/src/lib/api';

type Trial = { id: string; name: string; date: string; tyt_net: number; ayt_net: number; created_at: string; kind?: string; subject?: string; exam_type?: string; correct?: number; wrong?: number; blank?: number; duration_min?: number; publisher?: string; note?: string; net?: number };

type BranchStats = {
  total: number; average_net: number; improvement_pct: number;
  best_subject: { subject: string; average_net: number } | null;
  weakest_subject: { subject: string; average_net: number } | null;
  per_subject: { subject: string; count: number; last_net: number; best_net: number; average_net: number; improvement_pct: number; trend: { date: string; net: number }[]; exam_type?: string }[];
  recent: { id: string; subject: string; exam_type?: string; date: string; net: number; correct?: number; wrong?: number; blank?: number; duration_min?: number; publisher?: string }[];
};

type PublisherStats = {
  items: { publisher: string; total: number; solved: number; error_share_pct: number; success_pct: number }[];
  total_questions_with_publisher: number;
};

type TopicHeatmap = {
  courses: { course: string; total_errors: number; topics: { topic: string; total: number; pending: number; intensity: number; zone: string; priority: string }[] }[];
  max_total: number;
};

type Summary = {
  total_questions: number;
  solved: number;
  pending: number;
  root_cause: { reason: string; count: number; percentage: number }[];
  topic_alarms: { course: string; topic: string; count: number }[];
  predicted_score: number;
  course_breakdown: { course: string; total: number; solved: number }[];
  publisher_breakdown: { publisher: string; count: number }[];
  difficulty_breakdown: { difficulty: string; count: number; percentage: number }[];
  high_priority_alerts: { course: string; topic: string; count: number; exam_count: string }[];
};

const REASON_COLORS: Record<string, string> = {
  'Bilgi Eksikliği': '#F59E0B',
  'İşlem Hatası': '#EF4444',
  'Süre Yetmedi': '#8B5CF6',
  'Dikkatsizlik': '#10B981',
};

const DIFFICULTY_COLORS: Record<string, string> = {
  'Kolay': '#10B981',
  'Orta': '#F59E0B',
  'Zor': '#EF4444',
};

const W = Dimensions.get('window').width;

function heatmapColor(zone: string): string {
  switch (zone) {
    case 'high': return '#EF4444';
    case 'mid': return '#F59E0B';
    case 'low': return '#FDE68A';
    default: return '#1F2937';
  }
}

export default function AnalizScreen() {
  const [data, setData] = useState<Summary | null>(null);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [branchStats, setBranchStats] = useState<BranchStats | null>(null);
  const [pubStats, setPubStats] = useState<PublisherStats | null>(null);
  const [heatmap, setHeatmap] = useState<TopicHeatmap | null>(null);
  const [risks, setRisks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showTrialForm, setShowTrialForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, t, r, bs, ps, hm] = await Promise.all([
        api.analyticsSummary(),
        api.listTrials(),
        api.chronicRisks(),
        api.branchTrialStats(),
        api.publisherStats(),
        api.topicHeatmap(),
      ]);
      setData(s);
      setTrials(t);
      setRisks(r.items || []);
      setBranchStats(bs);
      setPubStats(ps);
      setHeatmap(hm);
    } catch (e) { console.log(e); }
  }, []);

  useEffect(() => { (async () => { await load(); setLoading(false); })(); }, [load]);
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const deleteTrial = async (id: string) => {
    try { await api.deleteTrial(id); await load(); } catch (e) { console.log(e); }
  };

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

        {/* High Priority Alerts */}
        {data.high_priority_alerts.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Ionicons name="alert-circle" size={16} color={theme.colors.danger} />
              <Text style={s.sectionTitle}>ÖSYM YÜKSEK ÖNCELİK UYARILARI</Text>
            </View>
            {data.high_priority_alerts.map((h, i) => (
              <View key={`${h.course}-${h.topic}`} testID={`hp-alert-${i}`} style={s.hpRow}>
                <View style={s.hpBadge}><Text style={s.hpBadgeText}>YÜKSEK</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.hpTopic}>{h.topic}: {h.count} Hata</Text>
                  <Text style={s.hpCourse}>{h.course}</Text>
                  <Text style={s.hpMsg}>YKS&apos;de ortalama {h.exam_count} soru geliyor!</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Difficulty Breakdown */}
        {data.difficulty_breakdown.some(d => d.count > 0) && (
          <View style={s.section}>
            <View style={s.sectionHeader}><View style={s.dotAmber} /><Text style={s.sectionTitle}>ZORLUK SEVİYESİ DAĞILIMI</Text></View>
            <View style={s.card}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {data.difficulty_breakdown.map(d => (
                  <View key={d.difficulty} testID={`diff-${d.difficulty}`} style={[s.diffTile, { borderColor: DIFFICULTY_COLORS[d.difficulty] }]}>
                    <Text style={[s.diffTileNum, { color: DIFFICULTY_COLORS[d.difficulty] }]}>{d.count}</Text>
                    <Text style={s.diffTileLabel}>{d.difficulty.toUpperCase()}</Text>
                    <Text style={s.diffTilePct}>%{d.percentage.toFixed(0)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* Publisher Breakdown — Yayın Bazlı Analiz (hata payı + başarı %) */}
        {pubStats && pubStats.items.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <View style={[s.dotAmber, { backgroundColor: '#8B5CF6' }]} />
              <Text style={s.sectionTitle}>YAYIN BAZLI ANALİZ</Text>
            </View>
            <Text style={s.caption}>Her yayının hata payı ve çözülme oranı</Text>
            <View style={s.card}>
              {pubStats.items.slice(0, 6).map(p => (
                <View key={p.publisher} testID={`pub-${p.publisher}`} style={s.pubRow}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={s.pubName}>{p.publisher}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <View style={[s.pubSuccessTag, { backgroundColor: p.success_pct >= 66 ? theme.colors.success : p.success_pct >= 33 ? theme.colors.brand : theme.colors.danger }]}>
                        <Text style={s.pubSuccessText}>%{p.success_pct.toFixed(0)} BAŞARI</Text>
                      </View>
                      <Text style={s.pubCount}>{p.solved}/{p.total}</Text>
                    </View>
                  </View>
                  <View style={s.barTrack}>
                    <View style={[s.barFill, { width: `${p.error_share_pct}%`, backgroundColor: '#8B5CF6' }]} />
                  </View>
                  <Text style={s.pubMeta}>Hata payı: %{p.error_share_pct.toFixed(0)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Konu Isı Haritası (Heatmap) */}
        {heatmap && heatmap.courses.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Ionicons name="grid" size={16} color={theme.colors.danger} />
              <Text style={s.sectionTitle}>KONU ISI HARİTASI</Text>
            </View>
            <Text style={s.caption}>Ders bazlı hata yoğunluğu — kırmızı bölge = riskli</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <View style={s.legendChip}><View style={[s.legendSq, { backgroundColor: '#10B981' }]} /><Text style={s.legendText}>DÜŞÜK</Text></View>
              <View style={s.legendChip}><View style={[s.legendSq, { backgroundColor: '#F59E0B' }]} /><Text style={s.legendText}>ORTA</Text></View>
              <View style={s.legendChip}><View style={[s.legendSq, { backgroundColor: '#EF4444' }]} /><Text style={s.legendText}>KIRMIZI ZONE</Text></View>
            </View>
            {heatmap.courses.slice(0, 8).map(c => (
              <View key={c.course} testID={`heatmap-${c.course}`} style={s.hmCard}>
                <View style={s.hmHead}>
                  <Text style={s.hmCourse} numberOfLines={1}>{c.course}</Text>
                  <Text style={s.hmTotal}>{c.total_errors} HATA</Text>
                </View>
                <View style={s.hmGrid}>
                  {c.topics.map(t => (
                    <View
                      key={t.topic}
                      testID={`hm-cell-${t.topic}`}
                      style={[s.hmCell, { backgroundColor: heatmapColor(t.zone) }]}
                    >
                      <Text style={s.hmCellTopic} numberOfLines={2}>{t.topic}</Text>
                      <Text style={s.hmCellCount}>{t.total}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Chronic Risks / Dynamic Error Tags */}
        {risks.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Ionicons name="warning" size={16} color={theme.colors.danger} />
              <Text style={s.sectionTitle}>KRONİK RİSK & TEKRAR ETİKETLERİ</Text>
            </View>
            <Text style={s.caption}>Hata sayısına göre otomatik etiketleme.</Text>
            {risks.slice(0, 12).map((r, i) => (
              <View key={`${r.course}-${r.topic}`} testID={`risk-${i}`} style={[s.riskRow, r.tag === 'Kronik Risk' && s.riskChronic]}>
                <Text style={{ fontSize: 16 }}>{r.tag === 'Kronik Risk' ? '🔴' : '🟡'}</Text>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={s.riskTopic}>{r.topic}</Text>
                    <View style={[s.riskTag, { backgroundColor: r.tag === 'Kronik Risk' ? theme.colors.danger : theme.colors.brand }]}>
                      <Text style={s.riskTagText}>{r.tag.toUpperCase()}</Text>
                    </View>
                  </View>
                  <Text style={s.riskCourse}>{r.course} · {r.total} hata · {r.pending} bekleyen</Text>
                  <Text style={s.riskAdvice}>{r.advice}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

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

        {/* Trial Score Logger */}
        <View style={s.section}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={s.sectionHeader}>
              <View style={s.dotAmber} />
              <Text style={s.sectionTitle}>DENEME NET TAKİPÇİSİ</Text>
            </View>
            <View style={{ flex: 1 }} />
            <Pressable testID="add-trial-btn" style={s.addTrialBtn} onPress={() => setShowTrialForm(true)}>
              <Ionicons name="add" size={16} color={theme.colors.onBrand} />
              <Text style={s.addTrialText}>DENEME EKLE</Text>
            </Pressable>
          </View>
          <Text style={s.caption}>TYT ve AYT net gelişim grafiği</Text>
          <View style={s.card}>
            {trials.length === 0 ? (
              <Text style={s.empty}>Henüz deneme kaydı yok. İlk denemeni ekle.</Text>
            ) : (
              <>
                <TrialChart trials={trials} />
                <View style={s.legendRow}>
                  <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: theme.colors.brand }]} /><Text style={s.legendText}>TYT NET</Text></View>
                  <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: '#8B5CF6' }]} /><Text style={s.legendText}>AYT NET</Text></View>
                </View>
                <View style={{ marginTop: 12 }}>
                  {trials.slice().reverse().map(t => (
                    <View key={t.id} testID={`trial-${t.id}`} style={s.trialRow}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={s.trialName} numberOfLines={1}>{t.name}</Text>
                          <View style={[s.trialKindTag, { backgroundColor: t.kind === 'Branş' ? '#8B5CF6' : theme.colors.brand }]}>
                            <Text style={s.trialKindText}>{(t.kind || 'Genel').toUpperCase()}</Text>
                          </View>
                        </View>
                        <Text style={s.trialDate}>
                          {t.date}
                          {t.subject ? ` · ${t.subject}` : ''}
                          {t.kind === 'Branş' && t.correct != null ? ` · D:${t.correct} Y:${t.wrong ?? 0}${t.blank != null ? ` B:${t.blank}` : ''}` : ''}
                        </Text>
                      </View>
                      <View style={s.trialNets}>
                        {t.kind === 'Branş' ? (
                          <Text style={s.trialNet}>
                            <Text style={{ color: t.exam_type === 'AYT' ? '#8B5CF6' : theme.colors.brand, fontWeight: '900' }}>
                              {(t.net ?? 0).toFixed(2)}
                            </Text>
                            {' '}NET
                          </Text>
                        ) : (
                          <>
                            <Text style={s.trialNet}><Text style={{ color: theme.colors.brand, fontWeight: '900' }}>{t.tyt_net.toFixed(1)}</Text> TYT</Text>
                            <Text style={s.trialNet}><Text style={{ color: '#8B5CF6', fontWeight: '900' }}>{t.ayt_net.toFixed(1)}</Text> AYT</Text>
                          </>
                        )}
                      </View>
                      <Pressable testID={`trial-del-${t.id}`} onPress={() => deleteTrial(t.id)} style={{ padding: 6 }}>
                        <Ionicons name="trash-outline" size={16} color={theme.colors.danger} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </>
            )}
          </View>
        </View>

        {/* Branş Denemesi İstatistiği */}
        {branchStats && branchStats.total > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <View style={[s.dotAmber, { backgroundColor: '#8B5CF6' }]} />
              <Text style={s.sectionTitle}>BRANŞ DENEMESİ İSTATİSTİĞİ</Text>
            </View>
            <Text style={s.caption}>Ders bazlı net gelişimi, en başarılı ve zayıf branşlar</Text>

            <View style={s.card}>
              <View style={s.branchSummaryRow}>
                <View style={s.branchStatBox}>
                  <Text testID="branch-total" style={s.branchStatNum}>{branchStats.total}</Text>
                  <Text style={s.branchStatLbl}>TOPLAM</Text>
                </View>
                <View style={s.vDivider} />
                <View style={s.branchStatBox}>
                  <Text testID="branch-avg-net" style={[s.branchStatNum, { color: '#8B5CF6' }]}>{branchStats.average_net.toFixed(2)}</Text>
                  <Text style={s.branchStatLbl}>ORT. NET</Text>
                </View>
                <View style={s.vDivider} />
                <View style={s.branchStatBox}>
                  <Text testID="branch-improvement" style={[s.branchStatNum, { color: branchStats.improvement_pct >= 0 ? theme.colors.success : theme.colors.danger }]}>
                    {branchStats.improvement_pct >= 0 ? '+' : ''}{branchStats.improvement_pct.toFixed(0)}%
                  </Text>
                  <Text style={s.branchStatLbl}>GELİŞİM</Text>
                </View>
              </View>

              {(branchStats.best_subject || branchStats.weakest_subject) && (
                <View style={{ marginTop: 14, gap: 8 }}>
                  {branchStats.best_subject && (
                    <View testID="branch-best" style={[s.branchTopRow, { borderColor: theme.colors.success }]}>
                      <Ionicons name="trophy" size={16} color={theme.colors.success} />
                      <Text style={s.branchTopLbl}>EN BAŞARILI</Text>
                      <Text style={s.branchTopSubject} numberOfLines={1}>{branchStats.best_subject.subject}</Text>
                      <Text style={[s.branchTopNet, { color: theme.colors.success }]}>{branchStats.best_subject.average_net.toFixed(2)}</Text>
                    </View>
                  )}
                  {branchStats.weakest_subject && branchStats.weakest_subject.subject !== branchStats.best_subject?.subject && (
                    <View testID="branch-weakest" style={[s.branchTopRow, { borderColor: theme.colors.danger }]}>
                      <Ionicons name="trending-down" size={16} color={theme.colors.danger} />
                      <Text style={s.branchTopLbl}>EN ZAYIF</Text>
                      <Text style={s.branchTopSubject} numberOfLines={1}>{branchStats.weakest_subject.subject}</Text>
                      <Text style={[s.branchTopNet, { color: theme.colors.danger }]}>{branchStats.weakest_subject.average_net.toFixed(2)}</Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            <Text style={[s.caption, { marginTop: 14 }]}>BRANŞA GÖRE DAĞILIM</Text>
            <View style={s.card}>
              {branchStats.per_subject.slice(0, 8).map(ps => (
                <View key={ps.subject} testID={`branch-ps-${ps.subject}`} style={s.branchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.branchSubjectName} numberOfLines={1}>{ps.subject}</Text>
                    <Text style={s.branchSubjectMeta}>
                      {ps.count} deneme · Son: {ps.last_net.toFixed(2)} · En iyi: {ps.best_net.toFixed(2)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={s.branchAvgNet}>{ps.average_net.toFixed(2)}</Text>
                    <Text style={[s.branchDelta, { color: ps.improvement_pct >= 0 ? theme.colors.success : theme.colors.danger }]}>
                      {ps.improvement_pct >= 0 ? '↑' : '↓'} {Math.abs(ps.improvement_pct).toFixed(0)}%
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {branchStats.recent.length > 0 && (
              <>
                <Text style={[s.caption, { marginTop: 14 }]}>SON 10 BRANŞ DENEMESİ TRENDİ</Text>
                <View style={s.card}>
                  <BranchTrendChart items={branchStats.recent.slice().reverse()} />
                </View>
              </>
            )}
          </View>
        )}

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
      <TrialFormModal
        visible={showTrialForm}
        onClose={() => setShowTrialForm(false)}
        onCreated={async () => { setShowTrialForm(false); await load(); }}
      />
    </SafeAreaView>
  );
}

function TrialChart({ trials }: { trials: Trial[] }) {
  const width = W - 64;
  const height = 200;
  const pad = { top: 20, right: 12, bottom: 30, left: 32 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;
  const sorted = trials.slice().sort((a, b) => a.date.localeCompare(b.date));
  const maxVal = Math.max(120, ...sorted.map(t => Math.max(t.tyt_net, t.ayt_net)));
  const minVal = 0;
  const n = sorted.length;
  const xFor = (i: number) => pad.left + (n === 1 ? chartW / 2 : (i / (n - 1)) * chartW);
  const yFor = (v: number) => pad.top + chartH - ((v - minVal) / (maxVal - minVal)) * chartH;

  const buildPath = (getVal: (t: Trial) => number) =>
    sorted.map((t, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i)} ${yFor(getVal(t))}`).join(' ');

  const yTicks = 4;
  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={width} height={height}>
        {/* grid */}
        {Array.from({ length: yTicks + 1 }).map((_, i) => {
          const y = pad.top + (i / yTicks) * chartH;
          const v = Math.round(maxVal - (i / yTicks) * (maxVal - minVal));
          return (
            <G key={i}>
              <Line x1={pad.left} y1={y} x2={pad.left + chartW} y2={y} stroke={theme.colors.border} strokeWidth={1} />
              <SvgText x={pad.left - 6} y={y + 3} fill={theme.colors.onSurfaceSecondary} fontSize={9} textAnchor="end">{v}</SvgText>
            </G>
          );
        })}
        {/* TYT line */}
        {n > 0 && <Path d={buildPath(t => t.tyt_net)} stroke={theme.colors.brand} strokeWidth={2.5} fill="none" />}
        {sorted.map((t, i) => <Circle key={`tyt-${i}`} cx={xFor(i)} cy={yFor(t.tyt_net)} r={4} fill={theme.colors.brand} />)}
        {/* AYT line */}
        {n > 0 && <Path d={buildPath(t => t.ayt_net)} stroke="#8B5CF6" strokeWidth={2.5} fill="none" />}
        {sorted.map((t, i) => <Circle key={`ayt-${i}`} cx={xFor(i)} cy={yFor(t.ayt_net)} r={4} fill="#8B5CF6" />)}
        {/* x labels (deneme sırası) */}
        {sorted.map((_, i) => {
          if (n > 6 && i % Math.ceil(n / 6) !== 0 && i !== n - 1) return null;
          return <SvgText key={`x-${i}`} x={xFor(i)} y={height - 10} fill={theme.colors.onSurfaceSecondary} fontSize={9} textAnchor="middle">{i + 1}</SvgText>;
        })}
      </Svg>
    </View>
  );
}

function BranchTrendChart({ items }: { items: { date: string; net: number }[] }) {
  const width = W - 64;
  const height = 160;
  const pad = { top: 16, right: 12, bottom: 24, left: 32 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;
  const nets = items.map(i => i.net);
  const maxVal = Math.max(20, ...nets, 1);
  const minVal = Math.min(0, ...nets);
  const n = items.length;
  const xFor = (i: number) => pad.left + (n === 1 ? chartW / 2 : (i / (n - 1)) * chartW);
  const yFor = (v: number) => pad.top + chartH - ((v - minVal) / (maxVal - minVal || 1)) * chartH;
  const path = items.map((it, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i)} ${yFor(it.net)}`).join(' ');
  const yTicks = 3;
  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={width} height={height}>
        {Array.from({ length: yTicks + 1 }).map((_, i) => {
          const y = pad.top + (i / yTicks) * chartH;
          const v = (maxVal - (i / yTicks) * (maxVal - minVal)).toFixed(1);
          return (
            <G key={i}>
              <Line x1={pad.left} y1={y} x2={pad.left + chartW} y2={y} stroke={theme.colors.border} strokeWidth={1} />
              <SvgText x={pad.left - 6} y={y + 3} fill={theme.colors.onSurfaceSecondary} fontSize={9} textAnchor="end">{v}</SvgText>
            </G>
          );
        })}
        {n > 0 && <Path d={path} stroke="#8B5CF6" strokeWidth={2.5} fill="none" />}
        {items.map((it, i) => <Circle key={`br-${i}`} cx={xFor(i)} cy={yFor(it.net)} r={4} fill="#8B5CF6" />)}
        {items.map((it, i) => {
          if (n > 6 && i % Math.ceil(n / 6) !== 0 && i !== n - 1) return null;
          return <SvgText key={`bx-${i}`} x={xFor(i)} y={height - 8} fill={theme.colors.onSurfaceSecondary} fontSize={8} textAnchor="middle">{it.date.slice(5)}</SvgText>;
        })}
      </Svg>
    </View>
  );
}

function TrialFormModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [name, setName] = useState('');
  const [date, setDate] = useState(today);
  const [tyt, setTyt] = useState('');
  const [ayt, setAyt] = useState('');
  const [kind, setKind] = useState<'Genel' | 'Branş'>('Genel');
  const [examType, setExamType] = useState<'TYT' | 'AYT'>('TYT');
  const [subject, setSubject] = useState('');
  const [allCourses, setAllCourses] = useState<string[]>([]);
  const [publishers, setPublishers] = useState<string[]>([]);
  const [correct, setCorrect] = useState('');
  const [wrong, setWrong] = useState('');
  const [blank, setBlank] = useState('');
  const [duration, setDuration] = useState('');
  const [publisher, setPublisher] = useState('');
  const [note, setNote] = useState('');
  const [pickerOpen, setPickerOpen] = useState<false | 'subject' | 'publisher'>(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setName(''); setDate(today); setTyt(''); setAyt(''); setErr(null); setSaving(false);
      setKind('Genel'); setSubject(''); setExamType('TYT');
      setCorrect(''); setWrong(''); setBlank(''); setDuration(''); setPublisher(''); setNote('');
      setPickerOpen(false);
      (async () => {
        try {
          const c = await api.constants();
          setAllCourses(Object.keys(c.courses || {}));
          setPublishers(((c as any).publishers || []) as string[]);
        } catch { /* noop */ }
      })();
    }
  }, [visible, today]);

  // Dinamik ders filtresi — Sınav Türü prefix'ine göre
  const filteredCourses = allCourses.filter(c => c.startsWith(`${examType} `));

  // Otomatik net hesabı (D - Y/4)
  const calcNet = (): number | null => {
    const c = parseInt(correct, 10);
    const w = parseInt(wrong, 10);
    if (isNaN(c) || isNaN(w)) return null;
    return Math.round((c - w / 4) * 100) / 100;
  };
  const netPreview = calcNet();

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setErr('Tarih formatı: YYYY-AA-GG'); return; }
    setSaving(true); setErr(null);
    try {
      if (kind === 'Branş') {
        if (!subject) { throw new Error('Ders seçin'); }
        if (!subject.startsWith(`${examType} `)) { throw new Error(`${examType} için geçerli ders seçin`); }
        const c = parseInt(correct, 10);
        const w = parseInt(wrong, 10);
        if (isNaN(c) || isNaN(w)) { throw new Error('Doğru ve Yanlış sayısı zorunlu'); }
        const b = blank.trim() === '' ? undefined : parseInt(blank, 10);
        const d = duration.trim() === '' ? undefined : parseInt(duration, 10);
        await api.createTrial({
          name: name.trim() || undefined, date, kind: 'Branş',
          subject, exam_type: examType,
          correct: c, wrong: w,
          blank: b !== undefined && !isNaN(b) ? b : undefined,
          duration_min: d !== undefined && !isNaN(d) ? d : undefined,
          publisher: publisher || undefined,
          note: note.trim() || undefined,
        });
      } else {
        if (!name.trim()) { throw new Error('Deneme adı gerekli'); }
        const tytN = parseFloat(tyt.replace(',', '.'));
        const aytN = parseFloat(ayt.replace(',', '.'));
        if (isNaN(tytN) || isNaN(aytN)) { throw new Error('TYT ve AYT net değerleri sayısal olmalı'); }
        await api.createTrial({
          name: name.trim(), date, tyt_net: tytN, ayt_net: aytN, kind: 'Genel',
        });
      }
      onCreated();
    } catch (e: any) { setErr(e.message || 'Kayıt başarısız'); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={tf.overlay}>
        <View style={tf.sheet}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <View style={tf.head}>
              <Text style={tf.title}>DENEME EKLE</Text>
              <Pressable testID="trial-close" onPress={() => pickerOpen ? setPickerOpen(false) : onClose()}>
                <Ionicons name={pickerOpen ? 'arrow-back' : 'close'} size={24} color={theme.colors.onSurface} />
              </Pressable>
            </View>

            {!pickerOpen ? (
            <ScrollView contentContainerStyle={tf.body} keyboardShouldPersistTaps="handled">
              <Text style={tf.lbl}>DENEME TİPİ</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['Genel', 'Branş'] as const).map(k => (
                  <Pressable
                    key={k}
                    testID={`trial-kind-${k}`}
                    onPress={() => { setKind(k); if (k === 'Genel') setSubject(''); }}
                    style={[tf.kindBtn, kind === k && tf.kindBtnActive]}
                  >
                    <Text style={[tf.kindText, kind === k && tf.kindTextActive]}>{k === 'Branş' ? 'BRANŞ' : 'GENEL'}</Text>
                  </Pressable>
                ))}
              </View>

              {kind === 'Branş' && (
                <>
                  <Text style={tf.lbl}>SINAV TÜRÜ</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['TYT', 'AYT'] as const).map(e => (
                      <Pressable
                        key={e}
                        testID={`trial-exam-${e}`}
                        onPress={() => { setExamType(e); setSubject(''); }}
                        style={[tf.kindBtn, examType === e && tf.kindBtnActive]}
                      >
                        <Text style={[tf.kindText, examType === e && tf.kindTextActive]}>{e}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={tf.lbl}>BRANŞ / DERS ({examType})</Text>
                  <Pressable testID="trial-subject" style={tf.dropdown} onPress={() => setPickerOpen('subject')}>
                    <Text style={[tf.ddText, !subject && { color: theme.colors.muted }]}>{subject || `${examType} dersini seçin`}</Text>
                    <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceSecondary} />
                  </Pressable>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>DOĞRU</Text>
                      <TextInput testID="trial-correct" style={tf.input} value={correct} onChangeText={setCorrect}
                        placeholder="0" placeholderTextColor={theme.colors.muted} keyboardType="number-pad" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>YANLIŞ</Text>
                      <TextInput testID="trial-wrong" style={tf.input} value={wrong} onChangeText={setWrong}
                        placeholder="0" placeholderTextColor={theme.colors.muted} keyboardType="number-pad" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>BOŞ</Text>
                      <TextInput testID="trial-blank" style={tf.input} value={blank} onChangeText={setBlank}
                        placeholder="0" placeholderTextColor={theme.colors.muted} keyboardType="number-pad" />
                    </View>
                  </View>

                  {/* Otomatik Net Önizleme */}
                  <View testID="trial-net-preview" style={tf.netPreview}>
                    <Text style={tf.netPreviewLbl}>HESAPLANAN NET</Text>
                    <Text style={tf.netPreviewVal}>{netPreview !== null ? netPreview.toFixed(2) : '—'}</Text>
                    <Text style={tf.netPreviewFormula}>D − Y/4</Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>SÜRE (dk)</Text>
                      <TextInput testID="trial-duration" style={tf.input} value={duration} onChangeText={setDuration}
                        placeholder="Opsiyonel" placeholderTextColor={theme.colors.muted} keyboardType="number-pad" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>YAYINEVİ</Text>
                      <Pressable testID="trial-publisher" style={tf.dropdown} onPress={() => setPickerOpen('publisher')}>
                        <Text style={[tf.ddText, !publisher && { color: theme.colors.muted }]}>{publisher || 'Opsiyonel'}</Text>
                        <Ionicons name="chevron-down" size={16} color={theme.colors.onSurfaceSecondary} />
                      </Pressable>
                    </View>
                  </View>

                  <Text style={tf.lbl}>DENEME ADI (opsiyonel)</Text>
                  <TextInput testID="trial-name" style={tf.input} value={name} onChangeText={setName}
                    placeholder="Örn. Palme AYT Fizik Deneme 3" placeholderTextColor={theme.colors.muted} />

                  <Text style={tf.lbl}>NOT (opsiyonel)</Text>
                  <TextInput testID="trial-note" style={[tf.input, { height: 60, textAlignVertical: 'top' }]}
                    value={note} onChangeText={setNote} multiline
                    placeholder="Kısa notlarınız..." placeholderTextColor={theme.colors.muted} />
                </>
              )}

              {kind === 'Genel' && (
                <>
                  <Text style={tf.lbl}>DENEME ADI</Text>
                  <TextInput
                    testID="trial-name"
                    style={tf.input}
                    value={name} onChangeText={setName}
                    placeholder="Örn. Hız Yayınları Deneme 3"
                    placeholderTextColor={theme.colors.muted}
                  />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>TYT NET</Text>
                      <TextInput
                        testID="trial-tyt"
                        style={tf.input}
                        value={tyt} onChangeText={setTyt}
                        placeholder="0-120"
                        placeholderTextColor={theme.colors.muted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={tf.lbl}>AYT NET</Text>
                      <TextInput
                        testID="trial-ayt"
                        style={tf.input}
                        value={ayt} onChangeText={setAyt}
                        placeholder="0-160"
                        placeholderTextColor={theme.colors.muted}
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>
                </>
              )}

              <Text style={tf.lbl}>TARİH (YYYY-AA-GG)</Text>
              <TextInput
                testID="trial-date"
                style={tf.input}
                value={date} onChangeText={setDate}
                placeholder="2026-02-15"
                placeholderTextColor={theme.colors.muted}
                autoCapitalize="none"
              />

              {err && <Text style={tf.err}>{err}</Text>}
              <Pressable testID="trial-submit" style={[tf.submit, saving && { opacity: 0.6 }]} onPress={submit} disabled={saving}>
                {saving ? <ActivityIndicator color={theme.colors.onBrand} /> : <Text style={tf.submitText}>DENEME KAYDET</Text>}
              </Pressable>
            </ScrollView>
            ) : (
              <ScrollView>
                {pickerOpen === 'subject' && filteredCourses.map(c => (
                  <Pressable
                    key={c}
                    testID={`trial-subject-opt-${c}`}
                    style={tf.optRow}
                    onPress={() => { setSubject(c); setPickerOpen(false); }}
                  >
                    <Text style={tf.optText}>{c}</Text>
                    {subject === c && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                  </Pressable>
                ))}
                {pickerOpen === 'publisher' && (
                  <>
                    <Pressable testID="trial-pub-opt-none" style={tf.optRow} onPress={() => { setPublisher(''); setPickerOpen(false); }}>
                      <Text style={[tf.optText, { color: theme.colors.muted }]}>— Belirtme —</Text>
                      {publisher === '' && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                    </Pressable>
                    {publishers.map(p => (
                      <Pressable key={p} testID={`trial-pub-opt-${p}`} style={tf.optRow} onPress={() => { setPublisher(p); setPickerOpen(false); }}>
                        <Text style={tf.optText}>{p}</Text>
                        {publisher === p && <Ionicons name="checkmark" size={20} color={theme.colors.brand} />}
                      </Pressable>
                    ))}
                  </>
                )}
              </ScrollView>
            )}
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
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
  hpRow: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.danger, borderLeftWidth: 4, padding: 12, marginBottom: 8, gap: 10, borderRadius: theme.radius.md },
  hpBadge: { backgroundColor: theme.colors.danger, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 2, marginTop: 2 },
  hpBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  hpTopic: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '900' },
  hpCourse: { color: theme.colors.brand, fontSize: 11, marginTop: 2, fontWeight: '700' },
  hpMsg: { color: theme.colors.onSurfaceSecondary, fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  diffTile: { flex: 1, alignItems: 'center', paddingVertical: 12, borderWidth: 1, borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceTertiary },
  diffTileNum: { fontSize: 28, fontWeight: '900' },
  diffTileLabel: { color: theme.colors.onSurface, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 2 },
  diffTilePct: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', marginTop: 2 },
  pubRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  pubName: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '700' },
  pubCount: { color: '#8B5CF6', fontSize: 12, fontWeight: '900' },
  pubSuccessTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  pubSuccessText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  pubMeta: { color: theme.colors.onSurfaceSecondary, fontSize: 10, marginTop: 4 },
  legendChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendSq: { width: 12, height: 12, borderRadius: 2 },
  hmCard: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 10, borderRadius: theme.radius.md, marginBottom: 10 },
  hmHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  hmCourse: { flex: 1, color: theme.colors.onSurface, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  hmTotal: { color: theme.colors.danger, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  hmGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  hmCell: { width: 74, height: 60, padding: 4, justifyContent: 'space-between', borderRadius: 4 },
  hmCellTopic: { color: '#000', fontSize: 9, fontWeight: '800', lineHeight: 11 },
  hmCellCount: { color: '#000', fontSize: 14, fontWeight: '900', textAlign: 'right' },
  riskRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 12, marginBottom: 8, borderRadius: theme.radius.md },
  riskChronic: { borderColor: theme.colors.danger, borderLeftWidth: 4 },
  riskTopic: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '900' },
  riskCourse: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginTop: 2 },
  riskAdvice: { color: theme.colors.brand, fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  riskTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  riskTagText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  addTrialBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.brand, paddingHorizontal: 10, paddingVertical: 6, borderRadius: theme.radius.sm, marginBottom: 8 },
  addTrialText: { color: theme.colors.onBrand, fontWeight: '900', fontSize: 10, letterSpacing: 1 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 3, borderRadius: 1 },
  legendText: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  trialRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border, gap: 8 },
  trialName: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '700' },
  trialDate: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginTop: 2 },
  trialNets: { alignItems: 'flex-end', gap: 2 },
  trialNet: { color: theme.colors.onSurfaceSecondary, fontSize: 11 },
  trialKindTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 2 },
  trialKindText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  branchSummaryRow: { flexDirection: 'row', alignItems: 'center' },
  branchStatBox: { flex: 1, alignItems: 'center' },
  branchStatNum: { color: theme.colors.onSurface, fontSize: 24, fontWeight: '900' },
  branchStatLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 9, letterSpacing: 1.5, fontWeight: '700', marginTop: 2 },
  branchTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderLeftWidth: 4, padding: 10, borderRadius: theme.radius.sm, backgroundColor: theme.colors.surfaceTertiary },
  branchTopLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  branchTopSubject: { flex: 1, color: theme.colors.onSurface, fontSize: 13, fontWeight: '800' },
  branchTopNet: { fontSize: 15, fontWeight: '900' },
  branchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border, gap: 8 },
  branchSubjectName: { color: theme.colors.onSurface, fontSize: 13, fontWeight: '800' },
  branchSubjectMeta: { color: theme.colors.onSurfaceSecondary, fontSize: 11, marginTop: 2 },
  branchAvgNet: { color: '#8B5CF6', fontSize: 16, fontWeight: '900' },
  branchDelta: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
});

const tf = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, height: '75%', borderWidth: 1, borderColor: theme.colors.border },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  title: { color: theme.colors.onSurface, fontSize: 14, fontWeight: '900', letterSpacing: 1.5 },
  body: { padding: 16, paddingBottom: 32 },
  lbl: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.onSurface, padding: 12, fontSize: 14, borderRadius: theme.radius.sm },
  err: { color: theme.colors.danger, marginTop: 12, fontSize: 12 },
  submit: { backgroundColor: theme.colors.brand, padding: 14, alignItems: 'center', marginTop: 24, borderRadius: theme.radius.sm },
  submitText: { color: theme.colors.onBrand, fontWeight: '900', letterSpacing: 1.5, fontSize: 13 },
  kindBtn: { flex: 1, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, paddingVertical: 12, alignItems: 'center', borderRadius: theme.radius.sm },
  kindBtnActive: { backgroundColor: theme.colors.brand, borderColor: theme.colors.brand },
  kindText: { color: theme.colors.onSurfaceSecondary, fontWeight: '800', letterSpacing: 1.2, fontSize: 12 },
  kindTextActive: { color: theme.colors.onBrand },
  dropdown: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, padding: 14, borderRadius: theme.radius.sm },
  ddText: { flex: 1, color: theme.colors.onSurface, fontSize: 14 },
  optRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  optText: { color: theme.colors.onSurface, fontSize: 14 },
  netPreview: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, backgroundColor: theme.colors.surfaceTertiary, borderWidth: 1, borderColor: '#8B5CF6', borderLeftWidth: 4, borderRadius: theme.radius.sm },
  netPreviewLbl: { color: theme.colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  netPreviewVal: { flex: 1, color: '#8B5CF6', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  netPreviewFormula: { color: theme.colors.onSurfaceSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
});
