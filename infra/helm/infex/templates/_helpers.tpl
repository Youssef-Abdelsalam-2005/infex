{{- define "infex.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "infex.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}

{{- define "infex.namespace" -}}
{{- default .Release.Namespace .Values.global.namespace }}
{{- end }}

{{- define "infex.labels" -}}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: infex
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end }}

{{- define "infex.selectorLabels" -}}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "infex.postgresHost" -}}
{{- if .Values.postgres.enabled -}}
postgres
{{- else -}}
{{ .Values.external.postgresHost }}
{{- end -}}
{{- end }}

{{- define "infex.redisHost" -}}
{{- if .Values.redis.enabled -}}
redis
{{- else -}}
{{ .Values.external.redisHost }}
{{- end -}}
{{- end }}

{{- define "infex.qdrantHost" -}}
{{- if .Values.qdrant.enabled -}}
qdrant
{{- else -}}
{{ .Values.external.qdrantHost }}
{{- end -}}
{{- end }}

{{- define "infex.imageRegistry" -}}
{{- if .Values.global.imageRegistry -}}
{{ .Values.global.imageRegistry }}/
{{- end -}}
{{- end }}
