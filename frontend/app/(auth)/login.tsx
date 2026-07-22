import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { theme } from '@/src/lib/theme';
import { useAuth } from '@/src/lib/auth-context';

export default function LoginScreen() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    if (!email || !password) { setError('E-posta ve şifre gerekli'); return; }
    setLoading(true); setError(null);
    try {
      await login(email.trim(), password);
      router.replace('/(tabs)/panel');
    } catch (e: any) {
      setError(e.message || 'Giriş başarısız');
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.header}>
            <Text style={s.brand}>YKS</Text>
            <Text style={s.title}>AKILLI HATA DEFTERİ</Text>
            <View style={s.divider} />
            <Text style={s.subtitle}>Hatalarını takip et. Doğru sorulara odaklan.</Text>
          </View>

          <View style={s.form}>
            <Text style={s.label}>E-POSTA</Text>
            <TextInput
              testID="login-email-input"
              style={s.input}
              value={email}
              onChangeText={setEmail}
              placeholder="ornek@mail.com"
              placeholderTextColor={theme.colors.muted}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <Text style={s.label}>ŞİFRE</Text>
            <TextInput
              testID="login-password-input"
              style={s.input}
              value={password}
              onChangeText={setPassword}
              placeholder="En az 6 karakter"
              placeholderTextColor={theme.colors.muted}
              secureTextEntry
            />
            {error && <Text testID="login-error" style={s.error}>{error}</Text>}

            <Pressable testID="login-submit-button" style={[s.btn, loading && { opacity: 0.6 }]} onPress={onSubmit} disabled={loading}>
              {loading ? <ActivityIndicator color={theme.colors.onBrand} /> : <Text style={s.btnText}>GİRİŞ YAP</Text>}
            </Pressable>

            <Link href="/(auth)/register" asChild>
              <Pressable testID="go-to-register" style={s.linkBtn}>
                <Text style={s.linkText}>Hesabın yok mu? <Text style={s.linkAccent}>Kayıt ol</Text></Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  scroll: { flexGrow: 1, padding: theme.spacing.xl, justifyContent: 'center' },
  header: { marginBottom: theme.spacing.xxxl },
  brand: { fontSize: 56, fontWeight: '900', color: theme.colors.brand, letterSpacing: 4 },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.onSurface, letterSpacing: 2, marginTop: theme.spacing.xs },
  divider: { height: 2, backgroundColor: theme.colors.brand, width: 60, marginTop: theme.spacing.md },
  subtitle: { color: theme.colors.onSurfaceSecondary, fontSize: 14, marginTop: theme.spacing.md },
  form: {},
  label: { color: theme.colors.onSurfaceSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: theme.spacing.sm, marginTop: theme.spacing.md },
  input: { backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.onSurface, padding: theme.spacing.md, fontSize: 15, borderRadius: theme.radius.sm },
  error: { color: theme.colors.danger, marginTop: theme.spacing.md, fontSize: 13 },
  btn: { backgroundColor: theme.colors.brand, padding: theme.spacing.lg, marginTop: theme.spacing.xl, alignItems: 'center', borderRadius: theme.radius.sm },
  btnText: { color: theme.colors.onBrand, fontSize: 15, fontWeight: '800', letterSpacing: 1.5 },
  linkBtn: { marginTop: theme.spacing.xl, alignItems: 'center' },
  linkText: { color: theme.colors.onSurfaceSecondary, fontSize: 13 },
  linkAccent: { color: theme.colors.brand, fontWeight: '700' },
});
