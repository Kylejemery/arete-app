// The Agora is closed to teens (13-17) until there is a moderation plan (run
// B, Part B5). The database enforces it; this says so plainly instead of
// showing an empty room. Everyone else gets the same screens as before.
import { Stack } from 'expo-router';
import { SafeAreaView, Text, TouchableOpacity } from 'react-native';
import { useAgeStatus } from '../../hooks/useAgeStatus';
import { goBack } from '@/lib/navigation';

export default function AgoraLayout() {
  const { isTeen } = useAgeStatus();
  // A stack keeps the room list alive under an essay, so back returns to it
  // where the member left it.
  if (!isTeen) return <Stack screenOptions={{ headerShown: false, animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: '#1a1a2e' } }} />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#1a1a2e', padding: 28, justifyContent: 'center' }}>
      <Text style={{ color: '#c9a84c', fontSize: 22, fontWeight: '700', marginBottom: 10 }}>The Agora is not open to you yet</Text>
      <Text style={{ color: '#ccc', fontSize: 15, lineHeight: 22 }}>It is for members 18 and older for now. Your Cabinet is here whenever you want it.</Text>
      <TouchableOpacity onPress={() => goBack()} style={{ marginTop: 24 }}>
        <Text style={{ color: '#c9a84c', fontSize: 16, fontWeight: '600' }}>Go back</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}
