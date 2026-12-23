import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Modal 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

const ROLE_OPTIONS = [
  { key: 'advisor', label: '👨‍🏫 Advisor' },
  { key: 'president', label: '👑 President' },
  { key: 'general_secretary', label: '📝 General Secretary' },
  { key: 'committee', label: '🛡️ Committee Member' },
  { key: 'member', label: '👤 General Member' },
];

export default function ClubDetailsScreen({ route, navigation }) {
  const { club } = route.params;
  const [members, setMembers] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [myApplication, setMyApplication] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [canAssignRoles, setCanAssignRoles] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);

  useFocusEffect(
    React.useCallback(() => {
      fetchDetails();
    }, [])
  );

  async function fetchDetails() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      const { data: profile } = await supabase
        .from('profiles')
        .select('is_admin, is_super_admin, moderator_university_id')
        .eq('id', user.id)
        .single();
      setMyProfile(profile || null);

      const isSuper = !!profile?.is_super_admin;
      const isMod = isSuper || (
        profile?.is_admin && profile?.moderator_university_id === club.university_id
      );
      const isCreator = club.created_by === user.id;

      const { data: membersData, error } = await supabase
        .from('club_members')
        .select(`
          *,
          user:user_id (
            full_name, username, faculty, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months
          )
        `)
        .eq('club_id', club.id)
        .eq('status', 'approved')
        .order('created_at', { ascending: true });

      if (error) throw error;
      const mList = membersData || [];
      setMembers(mList);

      const myCommittee = mList.some(
        m => m.user_id === user.id && ['advisor','president','general_secretary','committee'].includes((m.role || '').toLowerCase())
      );
      setCanManage(!!(isSuper || isMod || isCreator || myCommittee));
      setCanAssignRoles(!!(isSuper || isMod || isCreator));

      const { data: appData } = await supabase
        .from('club_applications')
        .select('id, status, rejection_note')
        .eq('club_id', club.id)
        .eq('user_id', user.id)
        .maybeSingle();

      setMyApplication(appData || null);

      if (isSuper || isMod || isCreator || myCommittee) {
        const { count } = await supabase
          .from('club_applications')
          .select('id', { count: 'exact', head: true })
          .eq('club_id', club.id)
          .eq('status', 'pending');
        setPendingCount(count || 0);
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteClub() {
    Alert.alert('Delete Club', 'This will permanently delete the club and its applications.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('clubs').delete().eq('id', club.id);
          if (error) Alert.alert('Error', error.message);
          else navigation.goBack();
        }
      }
    ]);
  }

  async function changeMemberRole(memberId, newRole) {
    setRoleModalVisible(false);
    try {
      const { error } = await supabase
        .from('club_members')
        .update({ role: newRole })
        .eq('id', memberId);
      if (error) throw error;
      Alert.alert('Updated ✅', 'Role updated successfully.');
      fetchDetails();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  const isSuper = !!myProfile?.is_super_admin;
  const isModerator = !!myProfile?.is_admin && !isSuper;
  const isCreator = club.created_by === currentUserId;
  const myMember = members.find(m => m.user_id === currentUserId);
  const myClubRole = (myMember?.role || '').toLowerCase();

  const canAssignAllRoles = isSuper || isCreator || ['advisor','president'].includes(myClubRole);
  const canAssignAdvisorPresident = isModerator || ['committee','general_secretary'].includes(myClubRole);
  const canChangeRoles = canAssignAllRoles || canAssignAdvisorPresident;

  const allowedRoleOptions = canAssignAllRoles
    ? ROLE_OPTIONS
    : ROLE_OPTIONS.filter(r => ['advisor','president'].includes(r.key));

  const committeeMembers = members.filter(m =>
    ['advisor','president','general_secretary','committee'].includes((m.role || '').toLowerCase())
  );
  const generalMembers = members.filter(m =>
    !['advisor','president','general_secretary','committee'].includes((m.role || '').toLowerCase())
  );

  const roleLabel = (r) => {
    switch ((r || '').toLowerCase()) {
      case 'advisor': return '👨‍🏫 Advisor';
      case 'president': return '👑 President';
      case 'general_secretary': return '📝 General Secretary';
      case 'committee': return '🛡️ Committee Member';
      default: return '👤 Member';
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{club.name}</Text>
        {canAssignRoles ? (
          <TouchableOpacity onPress={deleteClub}>
            <Text style={{ fontSize: 18 }}>🗑️</Text>
          </TouchableOpacity>
        ) : <View style={{ width: 30 }} />}
      </View>

      <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 60 }}>
        <View style={styles.topCard}>
          <Text style={styles.clubName}>{club.name}</Text>
          <Text style={styles.clubCategory}>📌 {club.category}</Text>
          {club.description ? <Text style={styles.clubDesc}>{club.description}</Text> : null}
          {club.advisor_name ? <Text style={styles.meta}>👨‍🏫 Advisor: {club.advisor_name}</Text> : null}
          {club.contact_email ? <Text style={styles.meta}>📧 {club.contact_email}</Text> : null}

          {myApplication ? (
            myApplication.status === 'pending' ? (
              <View style={styles.pendingBox}>
                <Text style={styles.pendingBoxText}>⏳ Membership Application Pending</Text>
              </View>
            ) : myApplication.status === 'approved' ? (
              <View style={styles.memberBox}>
                <Text style={styles.memberBoxText}>✅ You are an approved member</Text>
              </View>
            ) : (
              <View style={styles.rejectedBox}>
                <Text style={styles.rejectedBoxText}>❌ Application Rejected</Text>
                {myApplication.rejection_note ? (
                  <Text style={{ fontSize: 11, color: '#991b1b', marginTop: 4 }}>{myApplication.rejection_note}</Text>
                ) : null}
              </View>
            )
          ) : (
            <TouchableOpacity
              style={styles.joinBtn}
              onPress={() => navigation.navigate('ApplyClub', { club })}
            >
              <Text style={styles.joinBtnText}>📝 Apply for Membership</Text>
            </TouchableOpacity>
          )}
        </View>

        {canManage && (
          <View style={styles.managerPanel}>
            <Text style={styles.managerTitle}>🛡️ Committee Panel</Text>
            <TouchableOpacity
              style={styles.reviewAppsBtn}
              onPress={() => navigation.navigate('ClubApplicationsReview', { club })}
            >
              <Text style={styles.reviewAppsBtnText}>
                📥 Review Membership Applications ({pendingCount})
              </Text>
            </TouchableOpacity>
            {canAssignRoles && (
              <TouchableOpacity
                style={styles.manageCommitteeBtn}
                onPress={() => navigation.navigate('ManageClubCommittee', { club })}
              >
                <Text style={styles.manageCommitteeBtnText}>
                  ⚙️ Manage Committee & Advisors
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <Text style={styles.sectionTitle}>🏛️ Committee & Advisors ({committeeMembers.length})</Text>
        {committeeMembers.length === 0 ? (
          <Text style={styles.emptyText}>No committee assigned yet.</Text>
        ) : (
          committeeMembers.map(m => {
            const u = m.user || {};
            const displayName = u.full_name || u.username || 'User';
            const role = (m.role || '').toLowerCase();
            const isSelf = m.user_id === currentUserId;
            const canMakeCommittee = canAssignAllRoles && ['advisor','president'].includes(role) && !isSelf;

            return (
              <View key={m.id} style={styles.memberCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{displayName}{isSelf ? ' (You)' : ''}</Text>
                  <Text style={styles.roleTag}>{roleLabel(m.role)}</Text>
                  {u.faculty ? <Text style={styles.memberMeta}>📚 {u.faculty}</Text> : null}
                </View>
                {!isSelf && canChangeRoles && (
                  <View style={{ alignItems: 'flex-end' }}>
                    {canMakeCommittee && (
                      <TouchableOpacity
                        style={styles.makeCommitteeBtn}
                        onPress={() => {
                          Alert.alert(
                            'Make Committee Member',
                            `Change ${displayName}'s role to Committee Member?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'Confirm', onPress: () => changeMemberRole(m.id, 'committee') }
                            ]
                          );
                        }}
                      >
                        <Text style={styles.makeCommitteeText}>🛡️ Make Committee</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.changeRoleBtn}
                      onPress={() => { setSelectedMember(m); setRoleModalVisible(true); }}
                    >
                      <Text style={styles.changeRoleText}>✏️ Change Role</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}

        <Text style={styles.sectionTitle}>👥 Members ({generalMembers.length})</Text>
        {generalMembers.length === 0 ? (
          <Text style={styles.emptyText}>No members yet. Be the first to join!</Text>
        ) : (
          generalMembers.map(m => {
            const u = m.user || {};
            const displayName = u.full_name || u.username || 'User';
            const badge = calculateAcademicStatus(u);
            const isSelf = m.user_id === currentUserId;

            return (
              <View key={m.id} style={styles.memberCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{displayName}{isSelf ? ' (You)' : ''}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
                      <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>
                        {badge.badgeLabel}
                      </Text>
                    </View>
                    {u.faculty ? <Text style={styles.memberMeta}>  📚 {u.faculty}</Text> : null}
                  </View>
                </View>
                {!isSelf && canAssignAllRoles && (
                  <TouchableOpacity
                    style={styles.changeRoleBtn}
                    onPress={() => { setSelectedMember(m); setRoleModalVisible(true); }}
                  >
                    <Text style={styles.changeRoleText}>✏️ Change Role</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Role Change Modal */}
      <Modal
        visible={roleModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setRoleModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Assign Role</Text>
            <Text style={styles.modalSubtitle}>
              {selectedMember?.user?.full_name || selectedMember?.user?.username}
            </Text>

            {allowedRoleOptions.map((r) => (
              <TouchableOpacity
                key={r.key}
                style={[
                  styles.roleOption,
                  selectedMember?.role === r.key && styles.roleOptionActive,
                ]}
                onPress={() => changeMemberRole(selectedMember.id, r.key)}
              >
                <Text
                  style={[
                    styles.roleOptionText,
                    selectedMember?.role === r.key && styles.roleOptionTextActive,
                  ]}
                >
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setRoleModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#1e293b', flex: 1, textAlign: 'center' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topCard: { backgroundColor: '#fff', padding: 18, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 18 },
  clubName: { fontSize: 21, fontWeight: 'bold', color: '#1e293b' },
  clubCategory: { fontSize: 13, color: '#6d28d9', fontWeight: 'bold', marginTop: 4 },
  clubDesc: { fontSize: 14, color: '#475569', lineHeight: 21, marginTop: 12 },
  meta: { fontSize: 13, color: '#64748b', marginTop: 8 },
  joinBtn: { backgroundColor: '#8b5cf6', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  joinBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  pendingBox: { backgroundColor: '#fef3c7', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  pendingBoxText: { color: '#92400e', fontWeight: 'bold', fontSize: 14 },
  memberBox: { backgroundColor: '#dcfce7', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  memberBoxText: { color: '#166534', fontWeight: 'bold', fontSize: 14 },
  rejectedBox: { backgroundColor: '#fee2e2', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  rejectedBoxText: { color: '#991b1b', fontWeight: 'bold', fontSize: 14 },
  managerPanel: { backgroundColor: '#ede9fe', padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#c4b5fd', marginBottom: 20 },
  managerTitle: { fontSize: 15, fontWeight: 'bold', color: '#5b21b6', marginBottom: 10 },
  reviewAppsBtn: { backgroundColor: '#8b5cf6', padding: 12, borderRadius: 10, alignItems: 'center', marginBottom: 8 },
  reviewAppsBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  manageCommitteeBtn: { backgroundColor: '#fff', padding: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#8b5cf6' },
  manageCommitteeBtnText: { color: '#6d28d9', fontWeight: 'bold', fontSize: 14 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 10, marginTop: 10 },
  memberCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  memberName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  roleTag: { fontSize: 12, color: '#6d28d9', fontWeight: 'bold', marginTop: 2 },
  memberMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  makeCommitteeBtn: { backgroundColor: '#ede9fe', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, marginBottom: 5 },
  makeCommitteeText: { fontSize: 11, fontWeight: 'bold', color: '#6d28d9' },
  changeRoleBtn: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  changeRoleText: { fontSize: 11, fontWeight: 'bold', color: '#475569' },
  emptyText: { fontSize: 13, color: '#94a3b8', textAlign: 'center', marginTop: 8, marginBottom: 12 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '88%', backgroundColor: '#fff', borderRadius: 15, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  modalSubtitle: { fontSize: 13, color: '#64748b', marginBottom: 12 },
  roleOption: { padding: 12, borderRadius: 10, backgroundColor: '#f1f5f9', marginBottom: 8 },
  roleOptionActive: { backgroundColor: '#8b5cf6' },
  roleOptionText: { fontSize: 14, fontWeight: 'bold', color: '#334155' },
  roleOptionTextActive: { color: '#fff' },
  cancelBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 10 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
});