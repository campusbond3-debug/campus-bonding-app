import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, TextInput, ScrollView 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native'; 
import * as Linking from 'expo-linking'; 
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function ResourcesScreen({ navigation }) {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [activeTab, setActiveTab] = useState('note'); 
  const [selectedFaculty, setSelectedFaculty] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [availableFaculties, setAvailableFaculties] = useState(['All']);

  useFocusEffect(
    React.useCallback(() => {
      fetchResources();
    }, [])
  );

  async function fetchResources() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data, error } = await supabase
        .from('resources')
        .select(`
          *,
          uploader:uploader_id (
            email, role, full_name, username, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setResources(data || []);

      if (data) {
        const uniqueFaculties = ['All', ...new Set(data.map(item => item.faculty).filter(Boolean))];
        setAvailableFaculties(uniqueFaculties);
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  // ডিলিট: প্রথমে Storage থেকে ফাইল, তারপর ডেটাবেস থেকে রো
  async function handleDelete(resourceId, fileUrl) {
    Alert.alert(
      'Delete Resource',
      'Are you sure you want to delete this resource?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              // ১. Storage থেকে ফাইল মুছে ফেলা
              if (fileUrl) {
                const fileName = decodeURIComponent(fileUrl.split('/').pop().split('?')[0]);
                if (fileName) {
                  const { error: storageError } = await supabase.storage
                    .from('resources-bucket')
                    .remove([fileName]);
                  if (storageError) {
                    console.log('Storage delete warning:', storageError.message);
                  }
                }
              }

              // ২. ডেটাবেস থেকে রিসোর্স রো মুছে ফেলা
              const { error } = await supabase
                .from('resources')
                .delete()
                .eq('id', resourceId);

              if (error) throw error;

              // ৩. UI থেকে সরিয়ে ফেলা
              setResources(prev => prev.filter(res => res.id !== resourceId));

            } catch (error) {
              Alert.alert('Delete Error', error.message);
            }
          }
        }
      ]
    );
  }

  const filteredResources = resources.filter(res => {
    const matchTab = res.category === activeTab;
    const matchFaculty = selectedFaculty === 'All' || res.faculty === selectedFaculty;
    const matchSearch = res.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchTab && matchFaculty && matchSearch;
  });

  const renderResource = ({ item }) => {
    const uploader = item.uploader || {};
    const status = calculateAcademicStatus(uploader);
    const uploaderName = uploader.full_name || uploader.username || (uploader.email ? uploader.email.split('@')[0] : 'Unknown');
    const uniShort = uploader.university?.short_name || uploader.university?.name || '';
    const isMyResource = item.uploader_id === currentUserId;

    let fileIcon = '📄';
    if (item.file_type === 'pdf') fileIcon = '📕';
    if (item.file_type === 'docx' || item.file_type === 'doc') fileIcon = '📘';
    if (item.file_type === 'png' || item.file_type === 'jpg' || item.file_type === 'jpeg') fileIcon = '🖼️';

    return (
      <TouchableOpacity style={styles.card} onPress={() => Linking.openURL(item.file_url)}>
        <View style={styles.cardHeader}>
          <Text style={styles.fileIcon}>{fileIcon}</Text>
          <View style={styles.titleContainer}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>

            <View style={styles.metaRow}>
              {uniShort ? <Text style={styles.metaText}>🏛️ {uniShort}</Text> : null}
              {item.faculty ? <Text style={styles.metaText}>📚 {item.faculty}</Text> : null}
            </View>

            <View style={styles.uploaderRow}>
              <Text style={styles.uploaderName} numberOfLines={1}>By: {uploaderName}</Text>
              <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
                <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>
                  {status.badgeLabel}
                </Text>
              </View>
            </View>
          </View>

          {isMyResource && (
            <TouchableOpacity 
              style={styles.deleteBtn} 
              onPress={() => handleDelete(item.id, item.file_url)}
            >
              <Text style={{ fontSize: 20 }}>🗑️</Text>
            </TouchableOpacity>
          )}
        </View>

        {item.description ? (
          <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <Text style={styles.downloadText}>Tap to view / download</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Resources</Text>
        <TouchableOpacity onPress={() => navigation.navigate('UploadResource')} style={styles.addBtn}>
          <Text style={styles.addBtnText}>+ Add</Text>
        </TouchableOpacity>
      </View>

      {/* সার্চ বার */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by title..."
          placeholderTextColor="#94a3b8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* Notes / Questions ট্যাব */}
      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[styles.tabBtn, activeTab === 'note' && styles.tabBtnActive]} 
          onPress={() => setActiveTab('note')}
        >
          <Text style={[styles.tabText, activeTab === 'note' && styles.tabTextActive]}>📝 Notes</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.tabBtn, activeTab === 'question' && styles.tabBtnActive]} 
          onPress={() => setActiveTab('question')}
        >
          <Text style={[styles.tabText, activeTab === 'question' && styles.tabTextActive]}>❓ Questions</Text>
        </TouchableOpacity>
      </View>

      {/* ডাইনামিক ফ্যাকাল্টি ফিল্টার */}
      <View style={{ height: 50 }}>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={styles.facultyFilterContainer}
        >
          {availableFaculties.map((fac) => (
            <TouchableOpacity 
              key={fac}
              style={[styles.facultyChip, selectedFaculty === fac && styles.facultyChipActive]}
              onPress={() => setSelectedFaculty(fac)}
            >
              <Text style={[styles.facultyText, selectedFaculty === fac && styles.facultyTextActive]}>{fac}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={filteredResources}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderResource}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No {activeTab}s found for this selection.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  addBtn: { backgroundColor: '#f3e8ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 },
  addBtnText: { color: '#8b5cf6', fontWeight: 'bold', fontSize: 14 },

  searchContainer: { padding: 15, backgroundColor: '#ffffff' },
  searchInput: { 
    backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 15, 
    paddingVertical: 10, fontSize: 15, color: '#1e293b' 
  },

  tabContainer: { flexDirection: 'row', backgroundColor: '#ffffff', paddingHorizontal: 15, paddingBottom: 10 },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabBtnActive: { borderBottomColor: '#8b5cf6' },
  tabText: { fontSize: 15, fontWeight: 'bold', color: '#94a3b8' },
  tabTextActive: { color: '#8b5cf6' },

  facultyFilterContainer: { paddingHorizontal: 15, alignItems: 'center', paddingTop: 10 },
  facultyChip: { 
    paddingHorizontal: 15, paddingVertical: 6, borderRadius: 20, 
    backgroundColor: '#ffffff', marginRight: 10, borderWidth: 1, borderColor: '#e2e8f0', 
    height: 35, justifyContent: 'center' 
  },
  facultyChipActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  facultyText: { color: '#64748b', fontWeight: '500', fontSize: 13 },
  facultyTextActive: { color: '#ffffff', fontWeight: 'bold' },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: { 
    backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 15, 
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, 
    shadowRadius: 5, elevation: 2 
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  fileIcon: { fontSize: 30, marginRight: 12, marginTop: 2 },
  titleContainer: { flex: 1, paddingRight: 8 },
  title: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  metaText: { fontSize: 11, color: '#64748b', marginRight: 10 },
  uploaderRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, flexWrap: 'wrap' },
  uploaderName: { fontSize: 12, color: '#475569', marginRight: 6, textTransform: 'capitalize' },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  deleteBtn: { padding: 5 },
  description: { fontSize: 14, color: '#475569', lineHeight: 20, marginBottom: 10 },
  downloadText: { fontSize: 12, color: '#8b5cf6', fontWeight: 'bold', textAlign: 'right' },
  emptyState: { alignItems: 'center', marginTop: 50 },
  emptyText: { fontSize: 15, color: '#64748b', textAlign: 'center' },
});