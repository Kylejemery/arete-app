Pod::Spec.new do |s|
  s.name           = 'AreteLiveActivity'
  s.version        = '1.0.0'
  s.summary        = 'Starts, updates and ends the Focus timer Live Activity.'
  s.description    = 'Local Expo module: the app side of the Focus and reading timer Live Activity drawn by the AreteWidget extension.'
  s.author         = ''
  s.homepage       = 'https://github.com/kylejemery/arete-app'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,mm,swift}'
end
