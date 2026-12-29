import React from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  Switch, Alert, Platform, ScrollView 
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';
import { AnimatedCard } from '../lib/AnimatedCard';

export default function SettingsScreen({ navigation }) {
  const { darkMode, toggleDarkMode, language, setLanguage, t, theme } = useSettings();

  async function handleLogout() {
    Alert.alert(t('logout'), 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: t('logout'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.auth.signOut();
          if (error) Alert.alert('Error', error.message);
          else navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
        }
      }
    ]);
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{t('settings')}</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={[styles.sectionTitle, { color: theme.subText }]}>{t('accountSection')}</Text>

        <AnimatedCard
          style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => navigation.navigate('Profile')}
          delay={0}
        >
          <Text style={[styles.rowTitle, { color: theme.text }]}>👤 {t('profile')}</Text>
          <Text style={styles.arrow}>→</Text>
        </AnimatedCard>

        <AnimatedCard
          style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => navigation.navigate('ForgotPassword')}
          delay={60}
        >
          <Text style={[styles.rowTitle, { color: theme.text }]}>🔑 {t('changePassword')}</Text>
          <Text style={styles.arrow}>→</Text>
        </AnimatedCard>

        <Text style={[styles.sectionTitle, { color: theme.subText, marginTop: 25 }]}>COMMUNITY</Text>

        <AnimatedCard
          style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => navigation.navigate('Leaderboard')}
          delay={120}
        >
          <Text style={[styles.rowTitle, { color: theme.text }]}>🏆 Leaderboard</Text>
          <Text style={styles.arrow}>→</Text>
        </AnimatedCard>

        <Text style={[styles.sectionTitle, { color: theme.subText, marginTop: 25 }]}>{t('preferences')}</Text>

        {/* Dark Mode Toggle */}
        <View style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.rowTitle, { color: theme.text }]}>🌙 {t('darkMode')}</Text>
          <Switch
            value={darkMode}
            onValueChange={toggleDarkMode}
            trackColor={{ false: '#cbd5e1', true: '#8b5cf6' }}
            thumbColor={darkMode ? '#ffffff' : '#f8fafc'}
          />
        </View>

        {/* Language Toggle */}
        <View style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.rowTitle, { color: theme.text }]}>🌐 {t('language')}</Text>
          <View style={{ flexDirection: 'row' }}>
            <TouchableOpacity
              style={[styles.langBtn, language === 'bn' && styles.langBtnActive]}
              onPress={() => setLanguage('bn')}
            >
              <Text style={[styles.langText, language === 'bn' && styles.langTextActive]}>বাংলা</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.langBtn, language === 'en' && styles.langBtnActive]}
              onPress={() => setLanguage('en')}
            >
              <Text style={[styles.langText, language === 'en' && styles.langTextActive]}>English</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Logout */}
        <AnimatedCard
          style={styles.logoutBtn}
          onPress={handleLogout}
          delay={180}
          activeOpacity={0.9}
        >
          <Text style={styles.logoutBtnText}>🚪 {t('logout')}</Text>
        </AnimatedCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  sectionTitle: { fontSize: 13, fontWeight: 'bold', marginBottom: 10, textTransform: 'uppercase' },
  rowCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, borderRadius: 14, borderWidth: 1, marginBottom: 10,
  },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  arrow: { fontSize: 18, color: '#94a3b8' },
  langBtn: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10,
    backgroundColor: '#f1f5f9', marginLeft: 6,
  },
  langBtnActive: { backgroundColor: '#8b5cf6' },
  langText: { fontSize: 13, fontWeight: 'bold', color: '#475569' },
  langTextActive: { color: '#ffffff' },
  logoutBtn: {
    backgroundColor: '#ef4444', padding: 15, borderRadius: 12,
    alignItems: 'center', marginTop: 30,
  },
  logoutBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
});