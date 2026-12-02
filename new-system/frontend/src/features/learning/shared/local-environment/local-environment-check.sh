#!/usr/bin/env bash
# 码起步本地环境体检。退出码：0 = 全部通过，1 = 有问题或无法核实。
set -u

failures=0
green='' red='' reset=''
if [[ -t 1 && ${TERM:-dumb} != dumb && -z ${NO_COLOR:-} ]]; then
  green=$'\e[32m' red=$'\e[31m' reset=$'\e[0m'
fi
java_docs='https://adoptium.net/installation/'
maven_docs='https://maven.apache.org/install.html'
settings_docs='https://maven.apache.org/settings.html#simple-values'
mysql_docs='https://dev.mysql.com/doc/refman/en/starting-server.html'
port_docs='https://docs.spring.io/spring-boot/how-to/webserver.html'

report() {
  if [[ $1 == yes ]]; then
    printf '%s[通过] %s · %s%s\n' "$green" "$2" "$3" "$reset"
  else
    failures=$((failures + 1))
    printf '%s[检查] %s · %s%s\n       %s\n' "$red" "$2" "$3" "$reset" "$4"
  fi
}

version_output() (
  unset MAVEN_OPTS MAVEN_ARGS MAVEN_BASEDIR MAVEN_PROJECTBASEDIR JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS _JAVA_OPTIONS
  export MAVEN_SKIP_RC=1
  cd / || return 1
  "$@" 2>&1
)

jdk_version() {
  local output
  output=$(version_output "$1" -version) || return
  [[ $output =~ ^javac[[:space:]]+([^[:space:]]+) ]] && printf '%s' "${BASH_REMATCH[1]}"
}

supported_jdk() {
  [[ $1 =~ ^(17|18|19|20|21)([^0-9]|$) ]]
}

read_repository_setting() {
  [[ -e $1 ]] || return 0
  if command -v python3 >/dev/null 2>&1; then
    python3 -B -c '
import sys
from xml.etree import ElementTree

root = ElementTree.parse(sys.argv[1]).getroot()
for child in root:
    if child.tag.rsplit("}", 1)[-1] == "localRepository":
        print((child.text or "").strip())
        break
' "$1" 2>/dev/null
  elif command -v xmllint >/dev/null 2>&1; then
    xmllint --nonet --xpath 'normalize-space(/*[local-name()="settings"]/*[local-name()="localRepository"])' "$1" 2>/dev/null
  else
    return 1
  fi
}

repository_path() {
  local options setting maven_home
  local override='-Dmaven\.repo\.local=("([^"]+)"|([^[:space:]"]+))'
  options="${MAVEN_OPTS:-} ${MAVEN_ARGS:-} ${JDK_JAVA_OPTIONS:-} ${JAVA_TOOL_OPTIONS:-} ${_JAVA_OPTIONS:-}"
  if [[ $options =~ $override ]]; then
    printf '%s' "${BASH_REMATCH[2]}${BASH_REMATCH[3]}"
    return
  fi
  setting=$(read_repository_setting "$HOME/.m2/settings.xml") || return 1
  if [[ -z $setting && $maven =~ Maven[[:space:]]home:[[:blank:]]([^[:cntrl:]]+) ]]; then
    maven_home=${BASH_REMATCH[1]}
    setting=$(read_repository_setting "$maven_home/conf/settings.xml") || return 1
  fi
  setting=${setting:-"$HOME/.m2/repository"}
  printf '%s' "${setting//\$\{user.home\}/$HOME}"
}

can_write_repository() {
  local directory=$1
  [[ $directory == /* && $directory != *'${'* ]] || return 1
  while [[ ! -d $directory ]]; do
    [[ ! -e $directory && ! -L $directory ]] || return 1
    directory=$(dirname -- "$directory")
  done
  [[ -w $directory && -x $directory ]]
}

printf '%s\n' '码起步 · 本地环境体检'

javac=$(type -P javac || :)
path_jdk=''
[[ -n $javac ]] && path_jdk=$(jdk_version "$javac") || :
java=$(type -P java || :)
runtime_version=''
java_pattern='(openjdk|java) version "([^"]+)"'
if [[ -n $java ]] && java_output=$(version_output "$java" -version) && [[ $java_output =~ $java_pattern ]]; then
  runtime_version=${BASH_REMATCH[2]}
fi
jdk_ok=no
if supported_jdk "$path_jdk" && [[ $path_jdk == "$runtime_version" ]]; then jdk_ok=yes; fi
report "$jdk_ok" 'JDK' "终端 java ${runtime_version:-不可用} / javac ${path_jdk:-不可用}" "选择 JDK 17–21，将同一套 JDK 的 bin 优先加入 PATH，重开终端运行 java -version、javac -version。$java_docs"

home_jdk=''
[[ ${JAVA_HOME:-} == /* && -x $JAVA_HOME/bin/javac && -x $JAVA_HOME/bin/java ]] && home_jdk=$(jdk_version "$JAVA_HOME/bin/javac") || :
home_ok=no
if supported_jdk "$home_jdk"; then home_ok=yes; fi
report "$home_ok" 'JAVA_HOME' "${home_jdk:-未设置或目录中没有可用的 javac}" '将 JAVA_HOME 指向 JDK 根目录，重开终端运行 printf "%s\n" "$JAVA_HOME"。'" $java_docs"

mvn=$(type -P mvn || :)
maven=''
[[ -n $mvn ]] && maven=$(version_output "$mvn" --version) || maven=''
maven_ok=no
maven_detail='mvn 不可用，请一并核对 JAVA_HOME'
if [[ $maven =~ Apache[[:space:]]Maven[[:space:]](([0-9]+)\.([0-9]+)\.([0-9]+)) ]]; then
  maven_detail="Apache Maven ${BASH_REMATCH[1]}"
  major=${BASH_REMATCH[2]} minor=${BASH_REMATCH[3]} patch=${BASH_REMATCH[4]}
  (( 10#$major > 3 || (10#$major == 3 && (10#$minor > 6 || (10#$minor == 6 && 10#$patch >= 3))) )) && maven_ok=yes
fi
report "$maven_ok" 'Maven' "$maven_detail" "配置 Maven 3.6.3 或更新版本，重开终端运行 mvn -v。$maven_docs"

if [[ -n ${HOME:-} ]] && repository=$(repository_path) && can_write_repository "$repository"; then
  report yes 'Maven 仓库权限' '按当前目录权限判断可写，未写入测试文件'
else
  report no 'Maven 仓库权限' '默认或配置的仓库路径无法确认可写' "查看 settings.xml 的 localRepository，核对目录权限或选用自己有写权限的绝对路径。$settings_docs"
fi

listeners=''
ports_known=no
if command -v ss >/dev/null 2>&1 && listeners=$(ss -H -ltn 2>/dev/null); then
  ports_known=yes
  listeners=$(printf '%s\n' "$listeners" | awk '{print $4}')
elif command -v lsof >/dev/null 2>&1; then
  listeners=$(lsof -nP -iTCP -sTCP:LISTEN -Fn 2>/dev/null)
  lsof_status=$?
  if [[ $lsof_status -le 1 ]]; then
    ports_known=yes
    listeners=$(printf '%s\n' "$listeners" | sed -n 's/^n//p')
  fi
fi

mysql_ok=no
mysql_detail='无法探测回环端口，核对本机 MySQL 服务或容器'
mysql_suggestion="运行 nc -vz 127.0.0.1 3306，或用 docker ps 查看容器。若使用其他端口，以 JDBC 地址为准。$mysql_docs"
if command -v nc >/dev/null 2>&1; then
  nc_timeout=(-w 1)
  [[ $(uname -s) == Darwin ]] && nc_timeout=(-G 1)
  if nc -z "${nc_timeout[@]}" 127.0.0.1 3306 >/dev/null 2>&1 ||
     nc -z "${nc_timeout[@]}" ::1 3306 >/dev/null 2>&1; then
    mysql_ok=yes
    mysql_detail='回环端口可连通，未验证数据库登录'
  else
    mysql_detail='回环端口不可达'
  fi
elif [[ $listeners =~ :3306($|[[:space:]]) ]]; then
  mysql_detail='检测到监听；缺少 nc，无法确认回环连通'
fi
if command -v pgrep >/dev/null 2>&1 && { pgrep -x mysqld >/dev/null 2>&1 || pgrep -x mariadbd >/dev/null 2>&1; }; then
  mysql_detail="$mysql_detail；检测到本机数据库进程"
fi
report "$mysql_ok" 'MySQL 3306' "$mysql_detail" "$mysql_suggestion"

for port in 8080 5178 5188; do
  port_ok=no
  if [[ $ports_known == no ]]; then
    port_detail='无法读取监听状态'
  elif [[ $listeners =~ :$port($|[[:space:]]) ]]; then
    port_detail='有进程正在监听'
  else
    port_ok=yes
    port_detail='未在当前用户可见范围发现监听'
  fi
  report "$port_ok" "端口 $port" "$port_detail" "运行 lsof -nP -iTCP:$port -sTCP:LISTEN 或 ss -ltnp 核对进程。若是自己启动的旧实例，可到原终端停止；Boot 换端口见 $port_docs"
done

git=$(type -P git || :)
if [[ -n $git ]] && git_version=$(version_output "$git" --version); then
  report yes 'Git' "$git_version"
else
  report no 'Git' '终端找不到可用的 Git' '安装 Git 后重开终端，运行 git --version。https://git-scm.com/install/'
fi

printf '体检完成 · %s 项待处理（退出码：0 全部通过，1 有待处理项）\n' "$failures"
if (( failures > 0 )); then exit 1; fi
exit 0
