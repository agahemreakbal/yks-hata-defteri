import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuth } from '@/src/lib/auth-context';
import { theme } from '@/src/lib/theme';

export default function Index() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.colors.brand} size="large" />
      </View>
    );
  }
  return user ? <Redirect href="/(tabs)/panel" /> : <Redirect href="/(auth)/login" />;
}
